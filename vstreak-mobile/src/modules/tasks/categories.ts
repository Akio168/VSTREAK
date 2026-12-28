export type Category = { id: string; name: string };

const GENERAL: Category = { id: 'general', name: 'General' };

export const TASK_CATEGORIES: readonly Category[] = [
  GENERAL,
  { id: 'study', name: 'Study' },
  { id: 'coding', name: 'Coding' },
  { id: 'fitness', name: 'Fitness' },
  { id: 'work', name: 'Work' },
  { id: 'personal', name: 'Personal' },
];

export const hasCategory = (id: string): boolean => TASK_CATEGORIES.some((c) => c.id === id);

/** A category the app does not have is shown as General. */
export const categoryOf = (id: string): Category => TASK_CATEGORIES.find((c) => c.id === id) ?? GENERAL;
