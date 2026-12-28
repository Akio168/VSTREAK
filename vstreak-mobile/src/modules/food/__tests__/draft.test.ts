import { amount, draftOf, editDraft, emptyDraft, portionOf, readDrafts, scaleDraft, type ItemDraft } from '@/modules/food/draft';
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

describe('portion', () => {
  const estimate = draftOf({ id: 'a', name: 'Rice', portion: '1 cup', kcal: 341, proteinG: 7, carbsG: null, fatG: 11, isEstimate: true });
  const read = (draft: ItemDraft) => {
    const result = readDrafts([draft]);
    if (!result.ok) throw new Error(result.message);
    return result.items[0];
  };

  test('scales calories and macros together, leaving unknown ones empty, and stays an estimate', () => {
    const scaled = scaleDraft(estimate, 1.5);
    expect(scaled).toMatchObject({ portion: '1½ × 1 cup', kcal: '512', proteinG: '11', carbsG: '', fatG: '17' });
    expect(portionOf(scaled)).toBe(1.5);
    expect(read(scaled).isEstimate).toBe(true);
  });

  test('always scales from the same base, so going back loses nothing', () => {
    const back = scaleDraft(scaleDraft(scaleDraft(estimate, 0.5), 2), 1);
    expect(back).toMatchObject({ portion: '1 cup', kcal: '341', proteinG: '7', fatG: '11' });
  });

  test('typed numbers become the new base and are no longer an estimate', () => {
    const typed = editDraft(scaleDraft(estimate, 2), { kcal: '500' });
    expect(portionOf(typed)).toBe(1);
    expect(read(typed).isEstimate).toBe(false);
    expect(scaleDraft(typed, 2).kcal).toBe('1000');
    expect(read(scaleDraft(typed, 2)).isEstimate).toBe(false);
  });

  test('a typed portion is not overwritten, and a long one is cut to the limit', () => {
    const typed = editDraft(scaleDraft(estimate, 2), { portion: 'a big bowl' });
    expect(scaleDraft(typed, 0.5)).toMatchObject({ portion: 'a big bowl', kcal: '171' });
    expect(read(typed).isEstimate).toBe(true);
    const long = scaleDraft({ ...estimate, portion: 'x'.repeat(80) }, 2);
    expect(long.portion).toHaveLength(80);
  });
});
