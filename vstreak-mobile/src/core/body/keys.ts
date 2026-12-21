export const bodyKeys = {
  measurements: (userId: string | undefined) => ['body', 'measurements', userId] as const,
};
