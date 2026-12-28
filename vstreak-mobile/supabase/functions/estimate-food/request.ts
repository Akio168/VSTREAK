export const MAX_PHOTOS = 4;
export const MAX_NOTE_LENGTH = 500;
/** 1.5 MB as base64. The app sends about 0.2 to 0.4 MB per photo. */
export const MAX_PHOTO_CHARS = 2_000_000;
export const MAX_BODY_CHARS = MAX_PHOTOS * MAX_PHOTO_CHARS + 10_000;

export type EstimateRequest = { photos: string[]; note: string };

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
// The first three bytes of every JPEG, FF D8 FF.
const JPEG_START = '/9j/';

const isPhoto = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= MAX_PHOTO_CHARS &&
  value.length % 4 === 0 &&
  value.startsWith(JPEG_START) &&
  BASE64.test(value);

/** The request with only its known fields, or null when anything is wrong with it. Links are never accepted. */
export function readRequest(rawBody: string): EstimateRequest | null {
  if (rawBody.length > MAX_BODY_CHARS) return null;
  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return null;
  }
  if (typeof body !== 'object' || body === null) return null;
  const { photos, note = '' } = body as Record<string, unknown>;
  if (!Array.isArray(photos) || photos.length < 1 || photos.length > MAX_PHOTOS || !photos.every(isPhoto)) return null;
  if (typeof note !== 'string' || note.length > MAX_NOTE_LENGTH) return null;
  return { photos, note: note.trim() };
}
