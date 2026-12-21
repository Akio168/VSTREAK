export type BodyMeasurement = {
  id: string;
  /** When the weight was taken (ISO timestamp). */
  measuredAt: string;
  /** The date of `measuredAt` in the profile time zone. */
  localDate: string;
  weightKg: number;
};
