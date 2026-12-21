import { measurementToDeleteRow, measurementToRow, rowToMeasurement } from '@/core/body/mappers';

const m = { id: 'b1', measuredAt: '2026-12-21T08:00:00.000Z', localDate: '2026-12-21', weightKg: 79.5 };

test('rowToMeasurement maps columns and converts numeric strings', () => {
  expect(
    rowToMeasurement({ id: 'b1', measured_at: '2026-12-21T08:00:00.000Z', local_date: '2026-12-21', weight_kg: '79.50' }),
  ).toEqual(m);
});

test('measurementToRow includes every NOT NULL column and the explicit owner, and no deleted_at', () => {
  const row = measurementToRow(m, 'u1');
  expect(row).toEqual({
    id: 'b1',
    user_id: 'u1',
    measured_at: '2026-12-21T08:00:00.000Z',
    local_date: '2026-12-21',
    weight_kg: 79.5,
  });
  expect('deleted_at' in row).toBe(false);
});

test('measurementToDeleteRow is the same row plus deleted_at', () => {
  expect(measurementToDeleteRow(m, 'u1', '2026-12-22T00:00:00.000Z')).toEqual({
    ...measurementToRow(m, 'u1'),
    deleted_at: '2026-12-22T00:00:00.000Z',
  });
});
