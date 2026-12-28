import { draftOf, emptyDraft, readDrafts, type ItemDraft } from '@/modules/food/draft';
import type { FoodItem } from '@/modules/food/types';

const estimate: FoodItem = {
  id: 'i1',
  name: 'Fried rice',
  portion: '1 plate',
  kcal: 520,
  proteinG: 13,
  carbsG: 72,
  fatG: 19,
  isEstimate: true,
};
const typed = (over: Partial<ItemDraft> = {}): ItemDraft => ({ ...emptyDraft('i1'), name: 'Rice', kcal: '200', ...over });
const read = (draft: ItemDraft) => {
  const result = readDrafts([draft]);
  if (!result.ok) throw new Error(result.message);
  return result.items[0];
};

test('an untouched estimate stays one', () => {
  expect(read(draftOf(estimate))).toEqual(estimate);
});

test.each(['kcal', 'proteinG', 'carbsG', 'fatG'] as const)('a changed %s ends the estimate', (field) => {
  expect(read({ ...draftOf(estimate), [field]: '1' }).isEstimate).toBe(false);
});

test('an emptied nutrient ends the estimate', () => {
  expect(read({ ...draftOf(estimate), fatG: '' })).toMatchObject({ fatG: null, isEstimate: false });
});

test('a changed name or portion does not end the estimate', () => {
  expect(read({ ...draftOf(estimate), name: 'Rice', portion: '2 plates' }).isEstimate).toBe(true);
});

test('a typed food is not an estimate, and nor is a saved typed one', () => {
  expect(read(typed()).isEstimate).toBe(false);
  expect(read(draftOf({ ...estimate, isEstimate: false })).isEstimate).toBe(false);
});

test('empty nutrients are not known, and zero is zero', () => {
  expect(read(typed({ proteinG: '', carbsG: '  ', fatG: '0' }))).toMatchObject({ proteinG: null, carbsG: null, fatG: 0 });
});

test('trims the texts and rounds numbers, with a comma as the decimal mark', () => {
  expect(read(typed({ name: ' Rice ', portion: ' a bowl ', kcal: '120,4', proteinG: '4.5' }))).toMatchObject({
    name: 'Rice',
    portion: 'a bowl',
    kcal: 120,
    proteinG: 5,
  });
});

test.each([
  ['1,200', 1200],
  ['1.200', 1200],
  ['10,000', 10_000],
  ['120.4', 120],
  ['0,500', 1],
])('reads %s kcal as %d', (value, kcal) => {
  expect(read(typed({ kcal: value })).kcal).toBe(kcal);
});

test.each([
  [{ name: '  ' }, 'Enter a name.'],
  [{ name: 'x'.repeat(81) }, 'Use at most 80 characters.'],
  [{ portion: 'x'.repeat(81) }, 'Use at most 80 characters.'],
  [{ kcal: '' }, 'Enter calories from 0 to 10,000.'],
  [{ kcal: 'many' }, 'Enter calories from 0 to 10,000.'],
  [{ kcal: '-1' }, 'Enter calories from 0 to 10,000.'],
  [{ kcal: '10001' }, 'Enter calories from 0 to 10,000.'],
  [{ proteinG: '1001' }, 'Grams must be from 0 to 1,000, or empty.'],
  [{ carbsG: 'x' }, 'Grams must be from 0 to 1,000, or empty.'],
  [{ fatG: '-2' }, 'Grams must be from 0 to 1,000, or empty.'],
])('names the food with the problem: %p', (over, message) => {
  const drafts = [typed(), typed({ id: 'i2', ...over })];
  expect(readDrafts(drafts)).toEqual({ ok: false, id: 'i2', message });
});

test('an empty list is refused', () => {
  expect(readDrafts([])).toEqual({ ok: false, id: null, message: 'Add at least one food.' });
});

test('more than 30 foods are refused', () => {
  const drafts = Array.from({ length: 31 }, (_, i) => typed({ id: `i${i}` }));
  expect(readDrafts(drafts)).toEqual({ ok: false, id: null, message: 'A meal can have at most 30 foods.' });
});
