import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { newId } from '@/core/offline/ids';
import { stripJpegMetadata } from '@/core/photos/jpeg';
import { preparedFolder } from '@/core/photos/photoCache';

export type PreparedPhoto = { id: string; uri: string };

const MAX_EDGE = 1280;

/**
 * Makes the only copy of a photo that may leave the phone: at most 1280 px on the longer side, JPEG, no metadata.
 * The size is limited while decoding, which also works when the picker reports no dimensions.
 */
export async function preparePhoto(asset: { uri: string; width: number; height: number }): Promise<PreparedPhoto> {
  const context = ImageManipulator.manipulate(asset.uri, { maxWidth: MAX_EDGE, maxHeight: MAX_EDGE });
  try {
    const image = await context.renderAsync();
    try {
      const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.7 });
      return await cleanCopy(saved.uri);
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}

/** Writes the picture without its metadata and deletes the file it came from, whether or not that works. */
async function cleanCopy(uri: string): Promise<PreparedPhoto> {
  const source = new File(uri);
  try {
    const clean = stripJpegMetadata(await source.bytes());
    if (!clean) throw new Error('The photo could not be read.');
    const id = newId();
    const folder = preparedFolder();
    folder.create({ intermediates: true, idempotent: true });
    const target = new File(folder, `${id}.jpg`);
    target.create();
    await target.write(clean);
    return { id, uri: target.uri };
  } finally {
    source.delete();
  }
}

export const readBase64 = (photo: PreparedPhoto): Promise<string> => new File(photo.uri).base64();
