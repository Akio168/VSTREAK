import { reminders } from '@/core/reminders/reminders';
import { usePermission } from '@/core/usePermission';

export const useReminderPermission = () => usePermission(reminders);
