import { useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { ActionResult } from '@/core/actions';
import { addDays } from '@/core/dates';
import { dayText } from '@/modules/tasks/components/format';
import { confirmDelete } from '@/modules/tasks/components/confirmDelete';
import { missedText } from '@/modules/tasks/components/MissedList';
import { report } from '@/modules/tasks/components/notice';
import { TimeRow } from '@/modules/tasks/components/TimeRow';
import { useTaskActions } from '@/modules/tasks/hooks/useTaskActions';
import type { Change } from '@/modules/tasks/state';
import type { Missed } from '@/modules/tasks/types';
import { Button } from '@/ui/Button';
import { ChipRow } from '@/ui/ChipRow';
import { DateRow } from '@/ui/DateRow';
import { List } from '@/ui/List';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';
import { useReduceMotion } from '@/ui/useReduceMotion';

type Choice = 'today' | 'tomorrow' | 'other';

/** Gives a missed task a new day, or clears it. */
export function MoveSheet({ missed, today, onClose }: { missed: Missed; today: string; onClose: () => void }) {
  const styles = useStyles();
  const reduceMotion = useReduceMotion();
  const { moveTask, skipTask, deleteTask } = useTaskActions();
  const { task, times } = missed;
  const [choice, setChoice] = useState<Choice>('today');
  const [other, setOther] = useState<string | null>(null);
  const [time, setTime] = useState(task.timeMinutes);
  const [problem, setProblem] = useState<string | null>(null);
  const done = useRef(false);

  const otherDay = other ?? addDays(today, 2);
  const day = choice === 'today' ? today : choice === 'tomorrow' ? addDays(today, 1) : otherDay;
  const name = choice === 'other' ? dayText(day, today) : dayText(day, today).toLowerCase();

  const run = (action: () => ActionResult<Change>, text: string) => {
    if (done.current) return;
    const result = action();
    if (!result.ok) {
      setProblem(result.message);
      return;
    }
    done.current = true;
    report(result, text);
    onClose();
  };

  return (
    <Modal transparent visible animationType={reduceMotion === false ? 'slide' : 'fade'} onRequestClose={onClose}>
      <View style={styles.fill}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.scrim} />
        <SafeAreaView edges={['bottom']} style={styles.sheet} accessibilityViewIsModal>
          <ScrollView contentContainerStyle={styles.content} bounces={false}>
            <View style={styles.top}>
              <View style={styles.titles}>
                <Text variant="heading" accessibilityRole="header">
                  {task.title}
                </Text>
                <Text variant="footnote" tone="muted">
                  {times > 1 ? missedText(missed, today) : `Missed ${lower(missedText(missed, today))}`}
                </Text>
              </View>
              <Pressable accessibilityRole="button" onPress={onClose} style={styles.cancel}>
                <Text variant="headline" maxFontSizeMultiplier={1.35}>
                  Cancel
                </Text>
              </Pressable>
            </View>
            <ChipRow
              label="New day"
              wrap
              options={[
                { value: 'today', label: 'Today' },
                { value: 'tomorrow', label: 'Tomorrow' },
                { value: 'other', label: other ? dayText(other, today) : 'Choose a day' },
              ]}
              value={choice}
              onChange={setChoice}
            />
            <View style={styles.fields}>
              <List>
                {choice === 'other' ? (
                  <DateRow label="Day" value={otherDay} shown={dayText(otherDay, today)} min={today} onChange={setOther} />
                ) : null}
                <TimeRow value={time} onChange={setTime} />
              </List>
            </View>
            {task.repeatDays !== null ? (
              <Text variant="footnote" tone="muted">
                {`Makes one copy on the new day and keeps the series.${
                  times > 2 ? ` The ${times - 1} older missed days are skipped.` : times === 2 ? ' The older missed day is skipped.' : ''
                }`}
              </Text>
            ) : null}
            {problem ? (
              <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
                {problem}
              </Text>
            ) : null}
            <Button
              title={`Move to ${name}`}
              onPress={() =>
                run(
                  () => moveTask(task.id, missed.localDate, { localDate: day, timeMinutes: time }),
                  `Moved “${task.title}”`,
                )
              }
            />
            <Button
              title={times > 1 ? `Skip all ${times}` : 'Skip'}
              variant="ghost"
              onPress={() => run(() => skipTask(task.id), `Skipped “${task.title}”`)}
            />
            <Button
              title="Delete task"
              variant="danger"
              onPress={() => confirmDelete(task, () => run(() => deleteTask(task.id), `Deleted “${task.title}”`))}
            />
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

// "Missed yesterday", but "Missed Mon 14 Dec".
const lower = (text: string) => text.replace(/^Yesterday/, 'yesterday');

const useStyles = createStyles(({ colors }) => ({
  fill: { flex: 1, justifyContent: 'flex-end' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0, 0, 0, 0.5)' },
  sheet: { maxHeight: '90%', backgroundColor: colors.card, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  content: { padding: theme.spacing.gutter, gap: theme.spacing.sm },
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: theme.spacing.sm },
  titles: { flex: 1 },
  cancel: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end' },
  // The list is a card, which on this card needs an edge to be seen.
  fields: { borderWidth: 1, borderColor: colors.separator, borderRadius: theme.radius.lg },
}));
