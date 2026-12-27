export const foodKeys = {
  meals: (userId: string | undefined) => ['food', 'meals', userId] as const,
  settings: (userId: string | undefined) => ['food', 'settings', userId] as const,
  photoUrl: (userId: string | undefined, photoId: string) => ['food', 'photo-url', userId, photoId] as const,
};
