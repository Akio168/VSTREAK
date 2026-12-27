import { Directory, File, Paths } from 'expo-file-system';
import { clearPhotoCache, discardOriginals, discardPhotos, preparedFolder } from '@/core/photos/photoCache';

// The file system is the in-memory one that jest-expo supplies.
function file(folder: string, name: string): File {
  new Directory(Paths.cache, folder).create({ intermediates: true, idempotent: true });
  const made = new File(Paths.cache, folder, name);
  made.create({ overwrite: true });
  return made;
}

beforeEach(() => clearPhotoCache());

test('discards prepared copies, also ones already gone', () => {
  const copy = file('prepared-photos', 'a.jpg');
  const photos = [{ id: 'a', uri: copy.uri }];
  discardPhotos(photos);
  expect(copy.exists).toBe(false);
  expect(() => discardPhotos(photos)).not.toThrow();
});

test("discards the picker's originals, with anything else it left behind", () => {
  const chosen = file('ImagePicker', 'chosen.jpg');
  const leftover = file('ImagePicker', 'capture.jpg');
  discardOriginals([{ uri: chosen.uri }]);
  expect(chosen.exists).toBe(false);
  expect(leftover.exists).toBe(false);
});

test('never deletes a file outside the cache', () => {
  const library = new File(Paths.document, 'library.jpg');
  library.create({ overwrite: true });
  discardOriginals([{ uri: library.uri }]);
  expect(library.exists).toBe(true);
});

test('clears every folder that holds photos', () => {
  const files = ['prepared-photos', 'ImagePicker', 'ImageManipulator'].map((folder) => file(folder, 'x.jpg'));
  clearPhotoCache();
  expect(files.map((f) => f.exists)).toEqual([false, false, false]);
  expect(preparedFolder().exists).toBe(false);
  expect(() => clearPhotoCache()).not.toThrow();
});
