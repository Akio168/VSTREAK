import { stripJpegMetadata } from '@/core/photos/jpeg';

const SOI = [0xff, 0xd8];
const EOI = [0xff, 0xd9];
const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));
const segment = (marker: number, body: number[]) => [0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 0xff, ...body];

const jfif = segment(0xe0, ascii('JFIF\0rest'));
const exif = segment(0xe1, ascii('Exif\0\0GPS 3.1390,101.6869'));
const xmp = segment(0xe1, ascii('http://ns.adobe.com/xap/1.0/\0<x/>'));
const profile = segment(0xe2, ascii('ICC_PROFILE\0colours'));
const multiPicture = segment(0xe2, ascii('MPF\0index'));
const photoshop = segment(0xed, ascii('Photoshop 3.0\0'));
const adobe = segment(0xee, ascii('Adobe\0\0'));
const comment = segment(0xfe, ascii('taken at home'));
const table = segment(0xdb, [0, 1, 2, 3]);
const frame = segment(0xc0, [8, 0, 1, 0, 1, 1, 1, 0x11, 0]);
const huffman = segment(0xc4, [0, 1, 2]);
const scan = segment(0xda, [1, 1, 0, 0, 0x3f, 0]);
/** Entropy-coded data with a stuffed FF byte and restart markers. */
const data = [0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56, 0xff, 0xd7, 0x78];

const strip = (parts: number[][]) => {
  const result = stripJpegMetadata(new Uint8Array(parts.flat()));
  return result === null ? null : [...result];
};

describe('stripJpegMetadata', () => {
  test('removes EXIF, XMP, comments, multi-picture and other application segments', () => {
    const clean = strip([SOI, jfif, exif, xmp, multiPicture, photoshop, comment, table, frame, scan, data, EOI]);
    expect(clean).toEqual([SOI, jfif, table, frame, scan, data, EOI].flat());
  });

  test('keeps JFIF, Adobe and the colour profile', () => {
    const parts = [SOI, jfif, profile, adobe, table, frame, scan, data, EOI];
    expect(strip(parts)).toEqual(parts.flat());
  });

  test('drops everything behind the end of the image', () => {
    const appended = [SOI, exif, table, scan, data, EOI].flat();
    expect(strip([SOI, table, frame, scan, data, EOI, appended])).toEqual([SOI, table, frame, scan, data, EOI].flat());
  });

  test('keeps a second scan with its tables', () => {
    const parts = [SOI, table, frame, scan, data, huffman, scan, data, EOI];
    expect(strip([...parts, [1, 2, 3]])).toEqual(parts.flat());
  });

  test('drops fill bytes before a marker in the header', () => {
    expect(strip([SOI, [0xff, 0xff], table, scan, data, EOI])).toEqual([SOI, table, scan, data, EOI].flat());
  });

  test.each([
    ['EXIF', exif],
    ['a comment', comment],
    ['an unexpected marker', segment(0xf0, [1, 2])],
  ])('refuses %s between scans', (_name, extra) => {
    expect(strip([SOI, table, scan, data, extra, scan, data, EOI])).toBeNull();
  });

  test.each([
    ['nothing', []],
    ['only the start', [SOI]],
    ['a PNG', [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]]],
    ['cut off in a header segment', [SOI, table.slice(0, 5)]],
    ['cut off in the picture data', [SOI, table, scan, data]],
    ['without a scan', [SOI, table, EOI]],
    ['a length that is too small', [SOI, [0xff, 0xdb, 0, 1], scan, data, EOI]],
    ['no marker where one must be', [SOI, [0, 0, 0, 0], scan, data, EOI]],
    ['an end marker before the picture', [SOI, EOI, [0, 0], scan, data, EOI]],
  ])('refuses %s', (_name, parts) => {
    expect(strip(parts as number[][])).toBeNull();
  });
});
