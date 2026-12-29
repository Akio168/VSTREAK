import { View } from 'react-native';
import { dayLabel, shortDate } from '@/core/dates';
import { categoryOf } from '@/modules/tasks/categories';
import { timeText, weekdayIndex, WEEKDAY_NAMES } from '@/modules/tasks/components/format';
import { TaskRow } from '@/modules/tasks/components/TaskRow';
import type { Missed } from '@/modules/tasks/types';
import { List } from '@/ui/List';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

/** "Yesterday", a weekday of the last week, otherwise "Mon 14 Dec". */
function when(localDate: string, today: string): string {
  const label = dayLabel(localDate, today);
  return /^[A-Z]/.test(label) ? label : `${WEEKDAY_NAMES[weekdayIndex(localDate)].slice(0, 3)} ${shortDate(localDate, today)}`;
}

/** What a missed task says about itself, here and on the move sheet. */
export function missedText({ task, localDate, times }: Missed, today: string): string {
  const latest = when(localDate, today);
  if (times > 1) return `Missed ${times} times, last ${latest === 'Yesterday' ? 'yesterday' : latest}`;
  return task.timeMinutes === null ? latest : `${latest}, ${timeText(task.timeMinutes)}`;
}

type Props = {
  missed: Missed[];
  today: string;
  onTick: (missed: Missed) => void;
  onOpen: (taskId: string) => void;
  onMove: (missed: Missed) => void;
};

export function MissedList({ missed, today, onTick, onOpen, onMove }: Props) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <View style={styles.header} accessible accessibilityRole="header">
        <Text variant="heading" style={styles.title}>
          Missed
        </Text>
        <Text variant="label" tone="danger">
          {missed.length}
        </Text>
      </View>
      <List>
        {missed.map((row) => (
          <TaskRow
            key={row.task.id}
            title={row.task.title}
            meta={[{ text: missedText(row, today) }, { text: categoryOf(row.task.category).name }]}
            done={false}
            onToggle={() => onTick(row)}
            onOpen={() => onOpen(row.task.id)}
            onMove={() => onMove(row)}
          />
        ))}
      </List>
    </View>
  );
}

const useStyles = createStyles(() => ({
  section: { gap: theme.spacing.sm },
  header: { flexDirection: 'row', alignItems: 'baseline', paddingHorizontal: theme.spacing.xs },
  title: { flex: 1 },
}));
