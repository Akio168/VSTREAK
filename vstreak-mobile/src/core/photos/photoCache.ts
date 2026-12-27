import { Directory, File, Paths } from 'expo-file-system';

/** Where `preparePhoto` puts its copies. */
export const preparedFolder = () => new Directory(Paths.cache, 'prepared-photos');

// The names the picker and the manipulator use inside the cache folder.
const pickerFolder = () => new Directory(Paths.cache, 'ImagePicker');
const manipulatorFolder = () => new Directory(Paths.cache, 'ImageManipulator');

/** Removing a copy must never get in the way. The system empties the cache folder in the end anyway. */
function remove(open: () => File | Directory): void {
  try {
    const entry = open();
    if (entry.exists) entry.delete();
  } catch {
    // Left for the next sign-out.
  }
}

/** Deletes prepared copies that are no longer needed: after saving, or when a draft or one of its photos is dropped. */
export function discardPhotos(photos: readonly { uri: string }[]): void {
  for (const { uri } of photos) remove(() => new File(uri));
}

/**
 * Deletes the picker's own copies, which are the originals and may hold the location. The whole folder goes too,
 * with any capture left over from a time the app was closed. Pass only what the picker returned: on both systems
 * that is always a file it wrote itself, never the one in the photo library. Its folder is not compared with
 * ours, because the two come from different native modules and need not spell it the same way.
 */
export function discardOriginals(assets: readonly { uri: string }[]): void {
  discardPhotos(assets.filter(({ uri }) => uri.startsWith('file:')));
  remove(pickerFolder);
}

/** On sign-out. */
export function clearPhotoCache(): void {
  for (const folder of [preparedFolder, pickerFolder, manipulatorFolder]) remove(folder);
}
