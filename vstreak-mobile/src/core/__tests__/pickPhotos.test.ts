import { File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { pickPhotos, recoverPhotos, takePhoto } from '@/core/photos/pickPhotos';
import { preparePhoto } from '@/core/photos/preparePhoto';

jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
  getPendingResultAsync: jest.fn(),
}));
jest.mock('@/core/photos/preparePhoto', () => ({ preparePhoto: jest.fn() }));

const permission = ImagePicker.requestCameraPermissionsAsync as jest.Mock;
const camera = ImagePicker.launchCameraAsync as jest.Mock;
const library = ImagePicker.launchImageLibraryAsync as jest.Mock;
const pending = ImagePicker.getPendingResultAsync as jest.Mock;
const prepare = preparePhoto as jest.Mock;

const asset = (n: number) => ({ uri: `file:///${n}.jpg`, width: 100, height: 100 });
const chosen = (...numbers: number[]) => ({ canceled: false, assets: numbers.map(asset) });
const canceled = { canceled: true, assets: null };
const photoFor = ({ uri }: { uri: string }) => ({ id: uri.slice(8, -4), uri: `${uri}.prepared` });

beforeEach(() => {
  jest.resetAllMocks();
  permission.mockResolvedValue({ granted: true });
  prepare.mockImplementation(async (a) => photoFor(a));
});
afterEach(() => jest.restoreAllMocks());

describe('takePhoto', () => {
  test('asks for the camera, then prepares the photo without EXIF data', async () => {
    camera.mockResolvedValue(chosen(1));
    await expect(takePhoto()).resolves.toEqual({ ok: true, photos: [photoFor(asset(1))] });
    expect(permission).toHaveBeenCalledTimes(1);
    expect(camera).toHaveBeenCalledWith({ mediaTypes: 'images', exif: false });
  });

  test('a refused permission does not open the camera', async () => {
    permission.mockResolvedValue({ granted: false });
    await expect(takePhoto()).resolves.toEqual({ ok: false, reason: 'denied' });
    expect(camera).not.toHaveBeenCalled();
  });

  test('closing the camera is reported as canceled', async () => {
    camera.mockResolvedValue(canceled);
    await expect(takePhoto()).resolves.toEqual({ ok: false, reason: 'canceled' });
  });

  test.each([
    ['the permission request', () => permission.mockRejectedValue(new Error('x'))],
    ['the camera', () => camera.mockRejectedValue(new Error('x'))],
    [
      'the preparation',
      () => {
        camera.mockResolvedValue(chosen(1));
        prepare.mockRejectedValue(new Error('x'));
      },
    ],
  ])('a failure in %s is reported, not thrown', async (_name, arrange) => {
    arrange();
    await expect(takePhoto()).resolves.toEqual({ ok: false, reason: 'failed' });
  });
});

describe('pickPhotos', () => {
  test('opens the library without asking for a permission', async () => {
    library.mockResolvedValue(chosen(1, 2));
    await expect(pickPhotos(4)).resolves.toEqual({ ok: true, photos: [photoFor(asset(1)), photoFor(asset(2))] });
    expect(library).toHaveBeenCalledWith({ mediaTypes: 'images', exif: false, allowsMultipleSelection: true, selectionLimit: 4 });
    expect(permission).not.toHaveBeenCalled();
  });

  test('cuts the list when the picker does not keep to the limit', async () => {
    library.mockResolvedValue(chosen(1, 2, 3));
    await expect(pickPhotos(2)).resolves.toMatchObject({ photos: [{ id: '1' }, { id: '2' }] });
    expect(prepare).toHaveBeenCalledTimes(2);
  });

  // 0 means "no limit" to the picker.
  test('with no room left, nothing opens', async () => {
    await expect(pickPhotos(0)).resolves.toEqual({ ok: true, photos: [] });
    expect(library).not.toHaveBeenCalled();
  });

  test('closing the library is reported as canceled', async () => {
    library.mockResolvedValue(canceled);
    await expect(pickPhotos(4)).resolves.toEqual({ ok: false, reason: 'canceled' });
  });

  test('prepares one photo after another', async () => {
    library.mockResolvedValue(chosen(1, 2));
    let finish = () => {};
    prepare.mockImplementationOnce((a) => new Promise((resolve) => (finish = () => resolve(photoFor(a)))));
    const result = pickPhotos(4);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(prepare).toHaveBeenCalledTimes(1);
    finish();
    await result;
    expect(prepare).toHaveBeenCalledTimes(2);
  });

  test('one unusable photo fails the pick and removes the copies already made', async () => {
    const copy = new File(Paths.cache, 'first.jpg');
    copy.create({ overwrite: true });
    library.mockResolvedValue(chosen(1, 2));
    prepare.mockResolvedValueOnce({ id: '1', uri: copy.uri }).mockRejectedValueOnce(new Error('x'));
    await expect(pickPhotos(4)).resolves.toEqual({ ok: false, reason: 'failed' });
    expect(copy.exists).toBe(false);
  });
});

describe('recoverPhotos', () => {
  const onAndroid = () => jest.replaceProperty(Platform, 'OS', 'android');

  test('prepares the photo taken before Android closed the app', async () => {
    onAndroid();
    pending.mockResolvedValue(chosen(1));
    await expect(recoverPhotos()).resolves.toEqual([photoFor(asset(1))]);
  });

  test.each([
    ['nothing waiting', null],
    ['an error', { code: 'E', message: 'broken' }],
    ['a canceled result', canceled],
  ])('gives nothing for %s', async (_name, result) => {
    onAndroid();
    pending.mockResolvedValue(result);
    await expect(recoverPhotos()).resolves.toEqual([]);
    expect(prepare).not.toHaveBeenCalled();
  });

  test('never throws', async () => {
    onAndroid();
    pending.mockRejectedValue(new Error('x'));
    await expect(recoverPhotos()).resolves.toEqual([]);
    pending.mockResolvedValue(chosen(1));
    prepare.mockRejectedValue(new Error('x'));
    await expect(recoverPhotos()).resolves.toEqual([]);
  });

  test('does nothing on other systems', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    await expect(recoverPhotos()).resolves.toEqual([]);
    expect(pending).not.toHaveBeenCalled();
  });
});
