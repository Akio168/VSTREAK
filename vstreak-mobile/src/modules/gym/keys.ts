export const gymKeys = {
  exercises: (userId: string | undefined) => ['gym', 'exercises', userId] as const,
  history: (userId: string | undefined) => ['gym', 'history', userId] as const,
  sessions: (userId: string | undefined) => ['gym', 'sessions', userId] as const,
};
