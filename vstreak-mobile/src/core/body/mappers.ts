import type { BodyMeasurement } from '@/core/body/types';

export type MeasurementRow = {
  id: string;
  measured_at: string;
  local_date: string;
  weight_kg: number | string;
};

export const rowToMeasurement = (r: MeasurementRow): BodyMeasurement => ({
  id: r.id,
  measuredAt: r.measured_at,
  localDate: r.local_date,
  weightKg: Number(r.weight_kg),
});

/** Every NOT NULL column is included, because Postgres checks them on the proposed row even for an update. */
export const measurementToRow = (m: BodyMeasurement, userId: string) => ({
  id: m.id,
  user_id: userId,
  measured_at: m.measuredAt,
  local_date: m.localDate,
  weight_kg: m.weightKg,
});

export const measurementToDeleteRow = (m: BodyMeasurement, userId: string, deletedAt: string) => ({
  ...measurementToRow(m, userId),
  deleted_at: deletedAt,
});
