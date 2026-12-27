// The drawing itself is checked on a phone. This covers when the view reports ready or failed, and clean-up.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Body3D } from '@/ui/body/Body3D';
import { MUSCLE_GROUPS, type MuscleLevels } from '@/ui/bodyGroups';

const mockContext: { create?: (gl: unknown) => Promise<void> } = {};
const mockLoad = jest.fn();
const mockCreate = jest.fn();
jest.mock('expo-gl', () => ({
  GLView: (props: { onContextCreate: (gl: unknown) => Promise<void> }) => {
    mockContext.create = props.onContextCreate;
    return null;
  },
}));
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: unknown }) => children,
  usePanGesture: () => ({}),
  useTapGesture: () => ({}),
  useCompetingGestures: () => ({}),
}));
jest.mock('@/ui/body/loadBodyModel', () => ({ loadBodyModel: () => mockLoad() }));
jest.mock('@/ui/body/scene', () => ({ createBodyScene: (...args: unknown[]) => mockCreate(...args) }));

class FakeWebGL2 {}
const scene = () => ({
  draw: jest.fn(),
  paint: jest.fn(),
  rotation: () => 0,
  setRotation: jest.fn(),
  pick: jest.fn(() => null),
  dispose: jest.fn(),
});
const levels = Object.fromEntries(MUSCLE_GROUPS.map((g) => [g, 0])) as MuscleLevels;
const props = { levels, selected: null, onSelect: jest.fn(), summary: 'summary' };
const report = { onLoading: jest.fn(), onReady: jest.fn(), onFail: jest.fn() };

async function show() {
  const view = await render(<Body3D {...props} {...report} />);
  await fireEvent(screen.getByTestId('body-stage'), 'layout', { nativeEvent: { layout: { width: 360, height: 380 } } });
  return view;
}
const createContext = (gl: unknown = new FakeWebGL2()) => act(() => mockContext.create!(gl));

const original = globalThis.WebGL2RenderingContext;
beforeAll(() => {
  globalThis.WebGL2RenderingContext = FakeWebGL2 as unknown as typeof WebGL2RenderingContext;
});
afterAll(() => {
  globalThis.WebGL2RenderingContext = original;
});
beforeEach(() => {
  jest.clearAllMocks();
  mockLoad.mockResolvedValue(new ArrayBuffer(8));
});

test('paints, draws and reports ready, and disposes on unmount', async () => {
  const built = scene();
  mockCreate.mockResolvedValue(built);
  const view = await show();
  await createContext();
  expect(built.paint).toHaveBeenCalled();
  expect(built.draw).toHaveBeenCalled();
  expect(report.onReady).toHaveBeenCalledTimes(1);
  expect(report.onFail).not.toHaveBeenCalled();
  await view.unmount();
  expect(built.dispose).toHaveBeenCalledTimes(1);
});

test('a context without WebGL2 is a failure', async () => {
  await show();
  await createContext({});
  expect(report.onFail).toHaveBeenCalledTimes(1);
  expect(mockCreate).not.toHaveBeenCalled();
});

test.each([
  ['the model cannot be read', () => mockLoad.mockRejectedValue(new Error('gone'))],
  ['the scene cannot be built', () => mockCreate.mockRejectedValue(new Error('bad'))],
])('reports a failure when %s', async (_, arrange) => {
  arrange();
  await show();
  await createContext();
  expect(report.onFail).toHaveBeenCalledTimes(1);
  expect(report.onReady).not.toHaveBeenCalled();
});

test('a new context disposes the scene of the old one', async () => {
  const [first, second] = [scene(), scene()];
  mockCreate.mockResolvedValueOnce(first).mockResolvedValueOnce(second);
  await show();
  await createContext();
  await createContext();
  expect(first.dispose).toHaveBeenCalledTimes(1);
  expect(second.dispose).not.toHaveBeenCalled();
  expect(report.onLoading).toHaveBeenCalledTimes(2);
});

test('says nothing when the view is gone before the model has been read', async () => {
  let finish: (bytes: ArrayBuffer) => void = () => {};
  mockLoad.mockReturnValue(new Promise((resolve) => (finish = resolve)));
  const view = await show();
  let pending: Promise<void>;
  await act(() => {
    pending = mockContext.create!(new FakeWebGL2());
  });
  await view.unmount();
  finish(new ArrayBuffer(8));
  await pending!;
  expect(mockCreate).not.toHaveBeenCalled();
  expect(report.onReady).not.toHaveBeenCalled();
  expect(report.onFail).not.toHaveBeenCalled();
});

// Android can destroy the surface while the model loads, then make another one.
test('a context destroyed during loading is not a failure, and the next one is used', async () => {
  let alive = true;
  const gl = Object.assign(new FakeWebGL2(), {
    VERTEX_SHADER: 1,
    HIGH_FLOAT: 2,
    getShaderPrecisionFormat: () => (alive ? { precision: 23 } : undefined),
  });
  mockCreate.mockImplementationOnce(() => {
    alive = false;
    return Promise.reject(new TypeError("Cannot read property 'precision' of undefined"));
  });
  await show();
  await createContext(gl);
  expect(report.onFail).not.toHaveBeenCalled();
  expect(report.onReady).not.toHaveBeenCalled();

  mockCreate.mockResolvedValueOnce(scene());
  await createContext();
  expect(report.onReady).toHaveBeenCalledTimes(1);
});
