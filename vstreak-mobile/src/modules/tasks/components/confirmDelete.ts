import { Alert } from 'react-native';
import type { Task } from '@/modules/tasks/types';

/** Asks first, and says what happens to a series. */
export function confirmDelete(task: Task, remove: () => void): void {
  const series = task.repeatDays !== null;
  Alert.alert(
    series ? 'Delete this repeating task?' : 'Delete this task?',
    series ? `All coming days of “${task.title}” are removed. Past days keep their results.` : `“${task.title}” is removed.`,
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: remove },
    ],
  );
}
