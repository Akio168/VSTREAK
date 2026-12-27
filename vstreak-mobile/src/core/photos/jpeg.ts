/**
 * Removes EXIF (which can hold the location), XMP, comments and other extras from a JPEG. Keeps what decoding
 * needs, the colour profile included. Returns null when the bytes are not a well-formed JPEG.
 */
export function stripJpegMetadata(bytes: Uint8Array): Uint8Array<ArrayBuffer> | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const out = new Uint8Array(bytes.length);
  let size = 0;
  const copy = (from: number, to: number) => {
    out.set(bytes.subarray(from, to), size);
    size += to - from;
  };
  copy(0, 2);
  let at = 2;
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1];
    // Any number of FF bytes may pad the space before a marker.
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    const end = at + 2 + ((bytes[at + 2] << 8) | bytes[at + 3]);
    if (end < at + 4 || end > bytes.length) return null;
    if (marker === 0xda) {
      // The picture itself. Phones append extra images after its end marker, so stop there.
      const stop = endOfImage(bytes, end);
      if (stop === null) return null;
      copy(at, stop);
      return out.slice(0, size);
    }
    if (isNeeded(marker, bytes, at + 4, end)) copy(at, end);
    at = end;
  }
  return null;
}

function isNeeded(marker: number, bytes: Uint8Array, from: number, end: number): boolean {
  if (marker === 0xfe) return false; // comment
  if (marker < 0xe0 || marker > 0xef) return true; // not an application segment
  if (marker === 0xe0 || marker === 0xee) return true; // JFIF, and Adobe's colour transform
  const profile = 'ICC_PROFILE';
  return marker === 0xe2 && end - from > profile.length && [...profile].every((c, i) => bytes[from + i] === c.charCodeAt(0));
}

/** Huffman, arithmetic coding, scan, quantisation, line count and restart interval. */
const BETWEEN_SCANS: readonly number[] = [0xc4, 0xcc, 0xda, 0xdb, 0xdc, 0xdd];

/** The position after the end marker. Between scans of a progressive JPEG only tables and scan headers may appear. */
function endOfImage(bytes: Uint8Array, from: number): number | null {
  let at = from;
  while (at + 1 < bytes.length) {
    if (bytes[at] !== 0xff) {
      at += 1;
      continue;
    }
    const marker = bytes[at + 1];
    if (marker === 0xd9) return at + 2;
    if (marker === 0xff) at += 1;
    else if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7)) at += 2;
    else {
      // Anything else, metadata included, has no place here.
      if (!BETWEEN_SCANS.includes(marker) || at + 4 > bytes.length) return null;
      const length = (bytes[at + 2] << 8) | bytes[at + 3];
      if (length < 2) return null;
      at += 2 + length;
    }
  }
  return null;
}
