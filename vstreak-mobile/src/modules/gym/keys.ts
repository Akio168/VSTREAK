export const gymKeys = {
  exercises: (userId: string | undefined) => ['gym', 'exercises', userId] as const,
  history: (userId: string | undefined) => ['gym', 'history', userId] as const,
  regions: (userId: string | undefined, exerciseId: string | undefined) => ['gym', 'regions', userId, exerciseId] as const,
  regionMap: (userId: string | undefined) => ['gym', 'region-map', userId] as const,
  sessions: (userId: string | undefined) => ['gym', 'sessions', userId] as const,
};
