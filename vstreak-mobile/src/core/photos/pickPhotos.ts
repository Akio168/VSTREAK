import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { discardOriginals, discardPhotos } from '@/core/photos/photoCache';
import { preparePhoto, type PreparedPhoto } from '@/core/photos/preparePhoto';

export type PickResult = { ok: true; photos: PreparedPhoto[] } | { ok: false; reason: 'canceled' | 'denied' | 'failed' };

// No quality option: the default leaves the compression to `preparePhoto`, so it happens once.
const OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: 'images', exif: false };

/**
 * One after another, because a decoded photo takes a lot of memory. All of them, or none. Either way the picker's
 * copies are deleted, also those over the limit.
 */
async function prepareAll(assets: readonly ImagePicker.ImagePickerAsset[], limit = assets.length): Promise<PreparedPhoto[]> {
  const photos: PreparedPhoto[] = [];
  try {
    for (const asset of assets.slice(0, limit)) photos.push(await preparePhoto(asset));
  } catch (error) {
    discardPhotos(photos);
    throw error;
  } finally {
    discardOriginals(assets);
  }
  return photos;
}

export async function takePhoto(): Promise<PickResult> {
  try {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) return { ok: false, reason: 'denied' };
    const result = await ImagePicker.launchCameraAsync(OPTIONS);
    if (result.canceled) return { ok: false, reason: 'canceled' };
    return { ok: true, photos: await prepareAll(result.assets) };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}

/** The system's photo picker needs no permission: the app only gets what is chosen. */
export async function pickPhotos(limit: number): Promise<PickResult> {
  // To the picker, a limit of 0 means no limit.
  if (limit < 1) return { ok: true, photos: [] };
  try {
    const result = await ImagePicker.launchImageLibraryAsync({ ...OPTIONS, allowsMultipleSelection: true, selectionLimit: limit });
    if (result.canceled) return { ok: false, reason: 'canceled' };
    // Not every Android picker keeps to the limit.
    return { ok: true, photos: await prepareAll(result.assets, limit) };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}

/** Android can close the app while the camera is open. Returns the photo taken then, if any. */
export async function recoverPhotos(): Promise<PreparedPhoto[]> {
  if (Platform.OS !== 'android') return [];
  try {
    const result = await ImagePicker.getPendingResultAsync();
    if (!result || !('assets' in result) || !result.assets) return [];
    return await prepareAll(result.assets);
  } catch {
    return [];
  }
}
