import {
  HELPER_WEIGHTS,
  cycleRegionLevel,
  exerciseToArchiveRow,
  exerciseToRow,
  regionLabel,
  regionRows,
  selectionFromRegions,
  validateExerciseForm,
} from '@/modules/gym/customExercise';

test('regionLabel makes a readable name', () => {
  expect(regionLabel('front_delts')).toBe('Front delts');
  expect(regionLabel('chest')).toBe('Chest');
  expect(regionLabel('upper_back')).toBe('Upper back');
});

test('helper weights are light 0.3, medium 0.5, strong 0.7', () => {
  expect(HELPER_WEIGHTS).toEqual({ light: 0.3, medium: 0.5, strong: 0.7 });
});

describe('cycleRegionLevel', () => {
  test('cycles none > main > light > medium > strong > none', () => {
    let selection = {};
    selection = cycleRegionLevel(selection, 'chest');
    expect(selection).toEqual({ chest: 'main' });
    selection = cycleRegionLevel(selection, 'chest');
    expect(selection).toEqual({ chest: 'light' });
    selection = cycleRegionLevel(selection, 'chest');
    expect(selection).toEqual({ chest: 'medium' });
    selection = cycleRegionLevel(selection, 'chest');
    expect(selection).toEqual({ chest: 'strong' });
    selection = cycleRegionLevel(selection, 'chest');
    expect(selection).toEqual({});
  });
  test('a new main demotes the previous main to strong', () => {
    expect(cycleRegionLevel({ chest: 'main', triceps: 'light' }, 'lats')).toEqual({ chest: 'strong', triceps: 'light', lats: 'main' });
  });
  test('does not mutate its input', () => {
    const input = { chest: 'main' as const };
    cycleRegionLevel(input, 'lats');
    expect(input).toEqual({ chest: 'main' });
  });
});

describe('validateExerciseForm', () => {
  const ok = { name: 'Cable pullover', selection: { lats: 'main' as const }, existingNames: ['Bench press'] };
  test('a valid form passes', () => {
    expect(validateExerciseForm(ok)).toBeNull();
  });
  test('name rules', () => {
    expect(validateExerciseForm({ ...ok, name: '   ' })).toBe('Enter a name.');
    expect(validateExerciseForm({ ...ok, name: 'x'.repeat(81) })).toBe('Name can be at most 80 characters.');
    expect(validateExerciseForm({ ...ok, name: 'x'.repeat(80) })).toBeNull();
  });
  test('duplicate names are rejected case-insensitively, except the edited exercise itself', () => {
    expect(validateExerciseForm({ ...ok, name: ' bench PRESS ' })).toBe('An exercise with this name already exists.');
    expect(validateExerciseForm({ ...ok, name: 'Cable pullover', existingNames: ['Cable pullover'], editingName: 'Cable pullover' })).toBeNull();
  });
  test('exactly one main region is required', () => {
    expect(validateExerciseForm({ ...ok, selection: {} })).toBe('Choose one main muscle region.');
    expect(validateExerciseForm({ ...ok, selection: { lats: 'light' } })).toBe('Choose one main muscle region.');
    expect(validateExerciseForm({ ...ok, selection: { lats: 'main', chest: 'main' } })).toBe('Choose one main muscle region.');
  });
});

test('selectionFromRegions maps weights back to levels', () => {
  expect(
    selectionFromRegions([
      { region: 'chest', weight: 1 },
      { region: 'triceps', weight: 0.3 },
      { region: 'front_delts', weight: 0.5 },
      { region: 'forearms', weight: 0.7 },
      { region: 'abs', weight: 0.2 },
    ]),
  ).toEqual({ chest: 'main', triceps: 'light', front_delts: 'medium', forearms: 'strong', abs: 'light' });
});

describe('row builders', () => {
  const exercise = { id: 'e1', name: 'Cable pullover', equipment: 'cable' as const, kind: 'weighted' as const };

  test('exerciseToRow carries the explicit owner and every NOT NULL column, with no slug and no deleted_at', () => {
    const row = exerciseToRow(exercise, 'u1');
    expect(row).toEqual({ id: 'e1', user_id: 'u1', name: 'Cable pullover', equipment: 'cable', kind: 'weighted' });
    expect('deleted_at' in row).toBe(false);
  });
  test('exerciseToArchiveRow adds deleted_at', () => {
    expect(exerciseToArchiveRow(exercise, 'u1', '2026-12-23T00:00:00.000Z')).toEqual({
      ...exerciseToRow(exercise, 'u1'),
      deleted_at: '2026-12-23T00:00:00.000Z',
    });
  });
  test('regionRows writes selected regions and soft-deletes removed ones, keeping their old weight', () => {
    const rows = regionRows(
      'e1',
      { lats: 'main', biceps: 'medium' },
      [{ region: 'lats', weight: 1 }, { region: 'chest', weight: 0.3 }],
      '2026-12-23T00:00:00.000Z',
    );
    expect(rows).toEqual([
      { exercise_id: 'e1', region: 'lats', weight: 1, deleted_at: null },
      { exercise_id: 'e1', region: 'biceps', weight: 0.5, deleted_at: null },
      { exercise_id: 'e1', region: 'chest', weight: 0.3, deleted_at: '2026-12-23T00:00:00.000Z' },
    ]);
    expect(rows.every((r) => !('user_id' in r))).toBe(true);
  });
});
