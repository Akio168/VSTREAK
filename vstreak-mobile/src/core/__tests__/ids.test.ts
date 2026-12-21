import { newId } from '@/core/offline/ids';

test('produces a v4 UUID from the given bytes', () => {
  const allOnes = () => new Uint8Array(16).fill(0xff);
  expect(newId(allOnes)).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
});

test('has the canonical UUID shape for varied bytes', () => {
  const bytes = () => Uint8Array.from({ length: 16 }, (_, i) => i * 13);
  expect(newId(bytes)).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test('does not mutate the bytes it was given', () => {
  const source = new Uint8Array(16).fill(0xff);
  newId(() => source);
  expect(source[6]).toBe(0xff);
});
