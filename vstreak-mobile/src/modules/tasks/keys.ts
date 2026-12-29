export const taskKeys = {
  state: (userId: string | undefined) => ['tasks', 'state', userId] as const,
};
