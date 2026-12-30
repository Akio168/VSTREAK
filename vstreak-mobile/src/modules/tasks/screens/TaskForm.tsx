import { MenuView } from '@expo/ui/community/menu';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { NotificationsOff } from '@/core/reminders/NotificationsOff';
import { useReminderPermission } from '@/core/reminders/useReminderPermission';
import { useHasWorkoutToday } from '@/core/training/workoutToday';
import { useToday } from '@/core/useToday';
import type { TaskChanges } from '@/modules/tasks/api';
import { categoryOf, TASK_CATEGORIES } from '@/modules/tasks/categories';
import { confirmDelete } from '@/modules/tasks/components/confirmDelete';
import { dayText, reminderText, REMINDERS, WEEKDAY_NAMES } from '@/modules/tasks/components/format';
import { report } from '@/modules/tasks/components/notice';
import { TimeRow } from '@/modules/tasks/components/TimeRow';
import { useWeekInset } from '@/modules/tasks/components/useWeekInset';
import { useTaskActions } from '@/modules/tasks/hooks/useTaskActions';
import { useTasksLoad } from '@/modules/tasks/hooks/useTasksLoad';
import { useTaskState } from '@/modules/tasks/hooks/useTaskState';
import type { Task } from '@/modules/tasks/types';
import { Button } from '@/ui/Button';
import { DateRow } from '@/ui/DateRow';
import { Chevron, List } from '@/ui/List';
import { LoadState } from '@/ui/LoadState';
import { Screen } from '@/ui/Screen';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { SwitchRow } from '@/ui/SwitchRow';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { createStyles, theme } from '@/ui/theme';
import { useLeaveForm } from '@/ui/useLeaveForm';

type Repeat = 'never' | 'daily' | 'some';

const REPEATS: readonly { value: Repeat; label: string }[] = [
  { value: 'never', label: 'Never' },
  { value: 'daily', label: 'Daily' },
  { value: 'some', label: 'Some days' },
];
const DAILY = 127;
// The header covers the top, and the tab bar is hidden.
const EDGES = ['right', 'bottom', 'left'] as const;

/** A new task, or the one the route names. */
export function TaskForm() {
  const { id, day } = useLocalSearchParams<{ id?: string; day?: string }>();
  return id === undefined ? <Form startDay={day} /> : <ExistingTask id={id} />;
}

function ExistingTask({ id }: { id: string }) {
  const { data } = useTaskState();
  const load = useTasksLoad();
  const found = data?.tasks.find((t) => t.id === id);
  // As it was when editing began: a later fetch must not overwrite what is being typed, and deleting it
  // takes it out of the list before the screen has closed.
  const [before, setBefore] = useState(found);
  if (!before && found) setBefore(found);

  return (
    <>
      <Stack.Screen options={{ title: 'Edit task' }} />
      {before ? (
        <Form key={before.id} before={before} />
      ) : (
        <Screen edges={EDGES}>
          {data ? <Text tone="muted">Task not found.</Text> : <LoadState failed={load.failed} what="tasks" retry={load.retry} />}
        </Screen>
      )}
    </>
  );
}

function Form({ before, startDay }: { before?: Task; startDay?: string }) {
  const styles = useStyles();
  const hasWorkouts = useHasWorkoutToday();
  const inset = useWeekInset();
  const { today } = useToday();
  const { createTask, editTask, deleteTask } = useTaskActions();
  const series = !!before && before.repeatDays !== null;

  const [title, setTitle] = useState(before?.title ?? '');
  // Null until one is picked: a new task starts today, which waits for the profile's time zone.
  const [picked, setPicked] = useState<string | null>(before?.localDate ?? null);
  const [time, setTime] = useState(before?.timeMinutes ?? null);
  const [reminder, setReminder] = useState(before?.remindBefore ?? null);
  // Without a time there is none. The choice is kept, in case a time is set again.
  const remindBefore = time === null ? null : reminder;
  const { permission, ask } = useReminderPermission();
  const initialCategory = before ? categoryOf(before.category).id : 'general';
  const [category, setCategory] = useState(initialCategory);
  const initialRepeat: Repeat = !series ? 'never' : before.repeatDays === DAILY ? 'daily' : 'some';
  const [repeat, setRepeat] = useState<Repeat>(initialRepeat);
  const initialDays = initialRepeat === 'some' ? before!.repeatDays! : 0;
  const [weekdays, setWeekdays] = useState(initialDays);
  const [tickOnWorkout, setTickOnWorkout] = useState(before?.tickOnWorkout ?? false);
  const [problem, setProblem] = useState<string | null>(null);

  const offered = !before && startDay && today && startDay > today ? startDay : today;
  const date = picked ?? offered;
  const repeatDays = repeat === 'never' ? null : repeat === 'daily' ? DAILY : weekdays;
  const complete = title.trim() !== '' && date !== null && repeatDays !== 0;

  // Only what was changed is sent, so that an old date or an unknown category is left as it is.
  const changes: TaskChanges = {};
  if (before) {
    if (title !== before.title) changes.title = title;
    if (category !== initialCategory) changes.category = category;
    // A series starts where it started.
    if (!series && date && date !== before.localDate) changes.localDate = date;
    if (time !== before.timeMinutes) changes.timeMinutes = time;
    if (remindBefore !== before.remindBefore) changes.remindBefore = remindBefore;
    if (repeat !== initialRepeat || weekdays !== initialDays) changes.repeatDays = repeatDays;
    if (tickOnWorkout !== before.tickOnWorkout) changes.tickOnWorkout = tickOnWorkout;
  }
  const unsaved = before
    ? Object.keys(changes).length > 0
    : title !== '' || picked !== null || time !== null || category !== 'general' || repeat !== 'never' || tickOnWorkout;
  const { left, leave } = useLeaveForm(unsaved);

  const chooseReminder = (minutes: number | null) => {
    setReminder(minutes);
    if (minutes !== null) void ask();
  };

  const save = () => {
    if (left() || !complete) return;
    const result = before
      ? editTask(before.id, changes)
      : createTask({ title, category, localDate: date, timeMinutes: time, repeatDays, remindBefore, tickOnWorkout });
    if (!result.ok) {
      setProblem(result.message);
      return;
    }
    report(result, before ? `Saved “${title.trim()}”` : `Added “${title.trim()}”`);
    leave();
  };

  const remove = (task: Task) =>
    confirmDelete(task, () => {
      if (left()) return;
      const result = deleteTask(task.id);
      if (!result.ok) {
        setProblem(result.message);
        return;
      }
      report(result, `Deleted “${task.title}”`);
      leave();
    });

  return (
    <Screen
      keyboard
      liftFooter
      edges={EDGES}
      footer={
        <View style={styles.footer}>
          {problem ? (
            <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
              {problem}
            </Text>
          ) : null}
          <Button title={before ? 'Save changes' : 'Add task'} disabled={!complete} onPress={save} />
        </View>
      }
    >
      {series ? (
        <Text variant="footnote" tone="muted">
          Changes apply to the whole series. Past days keep their results.
        </Text>
      ) : null}
      <TextField
        accessibilityLabel="Title"
        placeholder="Title"
        value={title}
        onChangeText={setTitle}
        maxLength={120}
        autoCapitalize="sentences"
        autoCorrect
        autoFocus={!before}
      />
      <List>
        {series ? (
          // Not the shared row, whose value squeezes the title apart at large text.
          <View accessible style={styles.row}>
            <Text style={styles.label}>Starts</Text>
            <Text tone="muted">{today ? dayText(before.localDate, today) : ''}</Text>
          </View>
        ) : date && today ? (
          <DateRow
            label="Day"
            value={date}
            shown={dayText(date, today)}
            // A missed task keeps its own day until another is picked.
            min={before && before.localDate < today ? before.localDate : today}
            onChange={setPicked}
          />
        ) : null}
        <TimeRow value={time} onChange={setTime} />
        {time !== null ? (
          <MenuRow
            title="Reminder"
            value={reminderText(remindBefore)}
            options={REMINDERS.map((r) => ({ id: String(r.value), title: r.label, on: r.value === remindBefore }))}
            onPick={(id) => chooseReminder(REMINDERS.find((r) => String(r.value) === id)!.value)}
          />
        ) : null}
        <MenuRow
          title="Category"
          value={categoryOf(category).name}
          options={TASK_CATEGORIES.map((c) => ({ id: c.id, title: c.name, on: c.id === category }))}
          onPick={setCategory}
        />
      </List>
      {remindBefore !== null ? (
        <NotificationsOff
          permission={permission}
          ask={ask}
          text="Notifications are off for VSTREAK, so this reminder will not arrive. You can still save the task."
        />
      ) : null}
      <View style={styles.group}>
        <Text variant="label" tone="muted">
          Repeat
        </Text>
        <SegmentedControl label="Repeat" options={REPEATS} value={repeat} onChange={setRepeat} />
        {repeat === 'some' ? (
          <View style={[styles.days, { marginHorizontal: inset }]}>
            {WEEKDAY_NAMES.map((name, i) => {
              const on = (weekdays & (1 << i)) !== 0;
              return (
                <View key={name} style={styles.column}>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityLabel={name}
                    accessibilityState={{ checked: on }}
                    onPress={() => setWeekdays((mask) => mask ^ (1 << i))}
                    style={({ pressed }) => [styles.weekday, on && styles.on, pressed && styles.pressed]}
                  >
                    <Text variant="label" tone={on ? 'onTint' : 'default'} maxFontSizeMultiplier={1.35}>
                      {name[0]}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        ) : null}
      </View>
      {hasWorkouts ? (
        <View style={styles.group}>
          <List>
            <SwitchRow title="Tick after a workout" value={tickOnWorkout} onChange={setTickOnWorkout} />
          </List>
          {tickOnWorkout ? (
            <Text variant="footnote" tone="muted">
              Ticked for you on a day when you finish a workout.
            </Text>
          ) : null}
        </View>
      ) : null}
      {before ? <Button title="Delete task" variant="danger" onPress={() => remove(before)} /> : null}
    </Screen>
  );
}

type MenuRowProps = {
  title: string;
  value: string;
  options: { id: string; title: string; on: boolean }[];
  onPick: (id: string) => void;
};

/** A row that opens the platform's own menu. */
function MenuRow({ title, value, options, onPick }: MenuRowProps) {
  const styles = useStyles();
  return (
    <MenuView
      title={title}
      actions={options.map(({ id, title: name, on }) => ({ id, title: name, state: on ? 'on' : 'off' }))}
      onPressAction={({ nativeEvent }) => onPick(nativeEvent.event)}
    >
      <View accessible accessibilityRole="button" accessibilityLabel={`${title}, ${value}`} style={styles.row}>
        <Text style={styles.label}>{title}</Text>
        <Text tone="muted">{value}</Text>
        <Chevron />
      </View>
    </MenuView>
  );
}

const useStyles = createStyles(({ colors }) => ({
  footer: {
    paddingHorizontal: theme.spacing.gutter,
    paddingVertical: theme.spacing.sm,
    gap: theme.spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
  },
  row: {
    minHeight: 48,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignContent: 'center',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
  },
  label: { flexGrow: 1, flexShrink: 1 },
  group: { gap: theme.spacing.sm },
  days: { flexDirection: 'row' },
  column: { flex: 1, alignItems: 'center' },
  weekday: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: colors.tintFill },
  pressed: { opacity: 0.6 },
}));
