import { File, Paths } from 'expo-file-system';
import { ImageManipulator } from 'expo-image-manipulator';
import { preparePhoto, readBase64 } from '@/core/photos/preparePhoto';

jest.mock('expo-image-manipulator', () => ({ SaveFormat: { JPEG: 'jpeg' }, ImageManipulator: { manipulate: jest.fn() } }));
jest.mock('@/core/offline/ids', () => ({ newId: () => 'photo-1' }));

// The file system is the in-memory one that jest-expo supplies.
const manipulate = ImageManipulator.manipulate as jest.Mock;
const saveAsync = jest.fn();
const renderAsync = jest.fn();
const releaseContext = jest.fn();
const releaseImage = jest.fn();

const exif = [0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00];
const picture = [0xff, 0xda, 0x00, 0x02, 0x11, 0x22, 0xff, 0xd9];
const rendered = [0xff, 0xd8, ...exif, ...picture];
const clean = [0xff, 0xd8, ...picture];

const intermediate = new File(Paths.cache, 'manipulated.jpg');
const prepared = new File(Paths.cache, 'prepared-photos', 'photo-1.jpg');
const asset = { uri: 'file:///picked.jpg', width: 4000, height: 3000 };

function save(bytes: number[]) {
  saveAsync.mockImplementation(async () => {
    intermediate.create({ overwrite: true });
    intermediate.write(new Uint8Array(bytes));
    return { uri: intermediate.uri, width: 1280, height: 960 };
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  for (const file of [intermediate, prepared]) if (file.exists) file.delete();
  save(rendered);
  renderAsync.mockResolvedValue({ saveAsync, release: releaseImage });
  manipulate.mockReturnValue({ renderAsync, release: releaseContext });
});

describe('preparePhoto', () => {
  // The bounds limit the longer side, never enlarge, and also work when the picker reports no dimensions.
  test.each([
    ['landscape', 4000, 3000],
    ['portrait', 3000, 4000],
    ['small', 640, 480],
    ['unknown size', 0, 0],
  ])('decodes within 1280 px on both sides: %s', async (_name, width, height) => {
    await preparePhoto({ uri: asset.uri, width, height });
    expect(manipulate).toHaveBeenCalledWith(asset.uri, { maxWidth: 1280, maxHeight: 1280 });
  });

  test('saves as JPEG at quality 0.7', async () => {
    await preparePhoto(asset);
    expect(saveAsync).toHaveBeenCalledWith({ format: 'jpeg', compress: 0.7 });
  });

  test('gives a copy without metadata under a new name, and deletes the intermediate file', async () => {
    const photo = await preparePhoto(asset);
    expect(photo).toEqual({ id: 'photo-1', uri: prepared.uri });
    expect([...(await prepared.bytes())]).toEqual(clean);
    expect(intermediate.exists).toBe(false);
    expect(releaseContext).toHaveBeenCalledTimes(1);
    expect(releaseImage).toHaveBeenCalledTimes(1);
  });

  test('refuses a file it cannot clean, and leaves nothing behind', async () => {
    save([0x89, 0x50, 0x4e, 0x47]);
    await expect(preparePhoto(asset)).rejects.toThrow('could not be read');
    expect(intermediate.exists).toBe(false);
    expect(prepared.exists).toBe(false);
    expect(releaseContext).toHaveBeenCalledTimes(1);
    expect(releaseImage).toHaveBeenCalledTimes(1);
  });

  test('releases the context when rendering fails', async () => {
    renderAsync.mockRejectedValue(new Error('broken'));
    await expect(preparePhoto(asset)).rejects.toThrow('broken');
    expect(releaseContext).toHaveBeenCalledTimes(1);
  });
});

test('readBase64 gives the prepared bytes', async () => {
  const photo = await preparePhoto(asset);
  await expect(readBase64(photo)).resolves.toBe(Buffer.from(clean).toString('base64'));
});
