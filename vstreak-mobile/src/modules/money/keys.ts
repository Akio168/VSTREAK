export const moneyKeys = {
  entries: (userId: string | undefined) => ['money', 'entries', userId] as const,
  budgets: (userId: string | undefined) => ['money', 'budgets', userId] as const,
};
