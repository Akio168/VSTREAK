import { demoFor, hasDemos } from '@/modules/gym/demos/demo';

const assets = { dip: { start: 1, peak: 2 } };

test('finds the demo of a built-in exercise', () => {
  expect(demoFor('dip', assets)).toEqual({ start: 1, peak: 2 });
});

test('custom exercises, unknown slugs and object property names have none', () => {
  expect(demoFor(null, assets)).toBeNull();
  expect(demoFor('cable-woodchop', assets)).toBeNull();
  expect(demoFor('constructor', assets)).toBeNull();
});

test('tests never see the bundled images, on any machine', () => {
  expect(hasDemos).toBe(false);
  expect(demoFor('dip')).toBeNull();
});
