// The two files that load the speech packages, on a phone with their native parts and one without.
const mockNative = jest.fn();
jest.mock('expo', () => ({ requireOptionalNativeModule: (name: string) => mockNative(name) }));

const mockLoaded = jest.fn();
const mockRemove = jest.fn();
const mockModule = {
  isRecognitionAvailable: jest.fn(() => true),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  start: jest.fn(),
  stop: jest.fn(),
  abort: jest.fn(),
  addListener: jest.fn((_event: string, _listener: (event: unknown) => void) => ({ remove: mockRemove })),
};
jest.mock('expo-speech-recognition', () => {
  mockLoaded('recognition');
  return { ExpoSpeechRecognitionModule: mockModule };
});
const mockSpeech = { speak: jest.fn(), stop: jest.fn(async () => undefined), maxSpeechInputLength: 10 };
jest.mock('expo-speech', () => {
  mockLoaded('speech');
  return mockSpeech;
});

function load(present: boolean) {
  jest.resetModules();
  mockNative.mockImplementation(() => (present ? {} : null));
  return {
    recognizer: (require('@/core/assistant/recognizer') as typeof import('@/core/assistant/recognizer')).recognizer,
    speaker: (require('@/core/assistant/speaker') as typeof import('@/core/assistant/speaker')).speaker,
  };
}

beforeEach(() => jest.clearAllMocks());

test('without the native parts there is no voice, and the packages are not loaded', () => {
  expect(load(false)).toEqual({ recognizer: null, speaker: null });
  expect(mockNative.mock.calls.map(([name]) => name)).toEqual(['ExpoSpeechRecognition', 'ExpoSpeech']);
  expect(mockLoaded).not.toHaveBeenCalled();
});

test('asks for live words, and passes on what the phone sends', async () => {
  const { recognizer } = load(true);
  recognizer!.start('en-SG');
  expect(mockModule.start).toHaveBeenCalledWith({ lang: 'en-SG', interimResults: true, continuous: false });

  const handlers = { start: jest.fn(), result: jest.fn(), error: jest.fn(), end: jest.fn() };
  const remove = recognizer!.listen(handlers);
  const sent = Object.fromEntries(mockModule.addListener.mock.calls);
  sent.result({ isFinal: true, results: [{ transcript: 'lunch' }] });
  sent.error({ error: 'no-speech' });
  expect(handlers.result).toHaveBeenCalledWith('lunch', true);
  expect(handlers.error).toHaveBeenCalledWith('no-speech');
  remove();
  expect(mockRemove).toHaveBeenCalledTimes(4);
});

test.each([
  [{ granted: true, canAskAgain: true }, 'granted'],
  [{ granted: false, canAskAgain: true }, 'askable'],
  [{ granted: false, canAskAgain: false }, 'denied'],
])('permission %o is %s', async (response, permission) => {
  const { recognizer } = load(true);
  mockModule.requestPermissionsAsync.mockResolvedValue(response);
  await expect(recognizer!.ask()).resolves.toBe(permission);
});

test('a long text is spoken in parts, and is done after the last', () => {
  const { speaker } = load(true);
  const done = jest.fn();
  speaker!.speak('one two three', done);
  const parts = mockSpeech.speak.mock.calls;
  expect(parts.map(([text]) => text)).toEqual(['one two', 'three']);
  parts[0][1].onDone?.();
  expect(done).not.toHaveBeenCalled();
  parts[1][1].onDone();
  expect(done).toHaveBeenCalled();
});
