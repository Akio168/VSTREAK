import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useAuth } from '@/core/auth/AuthProvider';
import { addDays, longDate, resolveTimeZone } from '@/core/dates';
import { href } from '@/core/href';
import { SyncIndicator } from '@/core/offline/SyncIndicator';
import { useSyncStatus } from '@/core/offline/syncStatus';
import { useProfile } from '@/core/profile/profile';
import { useToday } from '@/core/useToday';
import { isDay } from '@/modules/tasks/api';
import { categoryOf } from '@/modules/tasks/categories';
import { Calendar } from '@/modules/tasks/components/Calendar';
import {
  calendarRows,
  minutesOfDay,
  pageTo,
  repeatText,
  timeText,
  WEEKDAY_NAMES,
  weekdayIndex,
  type CalendarMode,
} from '@/modules/tasks/components/format';
import { MissedList } from '@/modules/tasks/components/MissedList';
import { MoveSheet } from '@/modules/tasks/components/MoveSheet';
import { clearNotice, report } from '@/modules/tasks/components/notice';
import { TaskRow, type MetaPart } from '@/modules/tasks/components/TaskRow';
import { UndoBar } from '@/modules/tasks/components/UndoBar';
import { useLevelNews } from '@/modules/tasks/components/useLevelNews';
import { useWaitingTasks } from '@/modules/tasks/components/useWaitingTasks';
import { useProgress } from '@/modules/tasks/hooks/useProgress';
import { useTaskActions } from '@/modules/tasks/hooks/useTaskActions';
import { useTasksLoad } from '@/modules/tasks/hooks/useTasksLoad';
import { useTaskState } from '@/modules/tasks/hooks/useTaskState';
import { missedTasks } from '@/modules/tasks/missed';
import { HISTORY_DAYS, marksFor, occurrencesOn } from '@/modules/tasks/occurrences';
import type { Missed, Occurrence } from '@/modules/tasks/types';
import { Card } from '@/ui/Card';
import { FloatingButton } from '@/ui/FloatingButton';
import { icons } from '@/ui/Icon';
import { LinkButton } from '@/ui/LinkButton';
import { List } from '@/ui/List';
import { LoadState } from '@/ui/LoadState';
import { OutdatedNotice } from '@/ui/OutdatedNotice';
import { Screen } from '@/ui/Screen';
import { ScreenHeader } from '@/ui/ScreenHeader';
import { SectionHeader } from '@/ui/SectionHeader';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

const MODES: readonly { value: CalendarMode; label: string }[] = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
];
// A second press this soon is the same press: not an untick, and not a tick of what moved under the finger.
const TWICE_MS = 500;

export function TasksHome() {
  const styles = useStyles();
  const router = useRouter();
  const { session } = useAuth();
  const { today, nowMs } = useToday();
  const { data: profile } = useProfile();
  const { data: state } = useTaskState();
  const { data: progress } = useProgress();
  const load = useTasksLoad();
  const { paused } = useSyncStatus();
  const waiting = useWaitingTasks();
  const { completeTask, reopenTask } = useTaskActions();
  const { news, dismiss } = useLevelNews(session?.user.id, progress?.level);

  const [mode, setMode] = useState<CalendarMode>('week');
  // Null is today, so that the selection moves on at midnight.
  const [picked, setPicked] = useState<string | null>(null);
  const [moving, setMoving] = useState<Missed | null>(null);
  const pressed = useRef(new Map<string, number>());
  const heldUntil = useRef(0);

  const selected = picked ?? today;
  const first = today ? addDays(today, -HISTORY_DAYS) : null;
  const select = (date: string) => setPicked(date === today ? null : date);

  // A tapped reminder names its day. It is taken out of the route again, so that the next tap counts too.
  const { day } = useLocalSearchParams<{ day?: string }>();
  useEffect(() => {
    if (!day || !today || !first) return;
    if (isDay(day) && day >= first) setPicked(day === today ? null : day);
    router.setParams({ day: undefined });
  }, [day, today, first, router]);

  const open = (path: string) => {
    clearNotice();
    router.push(href(path));
  };

  const toggle = (taskId: string, title: string, localDate: string, done: boolean) => {
    const key = `${taskId}:${localDate}`;
    const now = Date.now();
    if (now < heldUntil.current || now - (pressed.current.get(key) ?? 0) < TWICE_MS) return;
    pressed.current.set(key, now);
    if (done) report(reopenTask(taskId, localDate), `Unticked “${title}”`);
    else report(completeTask(taskId, localDate), `Completed “${title}”`);
  };

  const ready = state && today && selected && first;
  const marks = ready ? marksFor(calendarRows(mode, selected).flat().filter((d) => d !== null), state.tasks, state.days, today) : {};
  const occurrences = ready ? occurrencesOn(selected, state.tasks, state.days) : [];
  const missed = ready ? missedTasks(state.tasks, state.days, today) : [];
  const none = !!ready && state.tasks.length === 0 && occurrences.length === 0;
  const allDone =
    occurrences.some((o) => o.status === 'done') && occurrences.every((o) => o.status === 'done' || o.status === 'skipped');
  const nowMinutes = minutesOfDay(nowMs, resolveTimeZone(profile?.timezone));

  const metaOf = ({ task, localDate, status }: Occurrence): MetaPart[] => {
    const parts: MetaPart[] = [];
    if (task.timeMinutes !== null) parts.push({ text: timeText(task.timeMinutes) });
    if (status === 'skipped') parts.push({ text: 'Skipped' });
    else if (status !== 'done' && today && localDate < today) parts.push({ text: 'Missed', alert: true });
    else if (status !== 'done' && localDate === today && task.timeMinutes !== null && task.timeMinutes < nowMinutes)
      parts.push({ text: 'Overdue', alert: true });
    parts.push({ text: categoryOf(task.category).name });
    if (task.repeatDays !== null) parts.push({ text: repeatText(task.repeatDays) });
    if (task.remindBefore !== null) parts.push({ text: 'Reminder' });
    if (task.tickOnWorkout) parts.push({ text: 'Ticks after a workout' });
    if (waiting.has(task.id) || waiting.has(`${task.id}:${localDate}`)) parts.push({ text: 'Waiting to sync' });
    return parts;
  };

  const eyebrow = progress
    ? [progress.level.name, progress.streak > 0 ? `${progress.streak}-day streak` : null].filter(Boolean).join(' · ')
    : ' ';

  const previous = ready ? pageTo(mode, selected, -1, first) : null;

  return (
    <>
      <Screen
        home
        floating={
          <View style={styles.floating} pointerEvents="box-none">
            <UndoBar />
            <FloatingButton
              title="New task"
              icon={icons.plus}
              onPress={() => open(selected && today && selected > today ? `/tasks/add?day=${selected}` : '/tasks/add')}
            />
          </View>
        }
      >
        <ScreenHeader eyebrow={eyebrow} title="Tasks" onProfile={() => open('/settings')} onAssistant={() => open('/assistant?from=tasks')} />
        {paused > 0 ? <SyncIndicator /> : null}
        {state && (load.outdated || load.failed) ? <OutdatedNotice retry={load.retry} /> : null}
        {news ? (
          <Card style={styles.news} accessibilityLiveRegion="polite">
            <View style={styles.grow}>
              <Text variant="headline">{`You reached ${news.name}`}</Text>
              <Text variant="footnote" tone="muted">{`${news.from.toLocaleString('en-US')} XP`}</Text>
            </View>
            <LinkButton title="OK" onPress={dismiss} />
          </Card>
        ) : null}
        <SegmentedControl label="Calendar" options={MODES} value={mode} onChange={setMode} />
        {today && selected && first ? (
          <Calendar
            mode={mode}
            selected={selected}
            today={today}
            first={first}
            marks={marks}
            onSelect={select}
            onPrevious={previous ? () => select(previous) : null}
            onNext={() => select(pageTo(mode, selected, 1, first)!)}
          />
        ) : null}

        {!ready ? (
          <LoadState failed={load.failed} what="tasks" retry={load.retry} />
        ) : none ? (
          <Card style={styles.empty}>
            <Text variant="headline" style={styles.center}>
              No tasks yet
            </Text>
            <Text variant="footnote" tone="muted" style={styles.center}>
              Add your first task to start a streak.
            </Text>
          </Card>
        ) : (
          <>
            {missed.length > 0 ? (
              <MissedList
                missed={missed}
                today={today}
                onTick={(m) => {
                  toggle(m.task.id, m.task.title, m.localDate, false);
                  // Its row goes, or shows the day before: another takes its place under the finger.
                  heldUntil.current = Date.now() + TWICE_MS;
                }}
                onOpen={(id) => open(`/tasks/task/${id}`)}
                onMove={(m) => {
                  clearNotice();
                  setMoving(m);
                }}
              />
            ) : null}
            <View style={styles.section}>
              <SectionHeader title={selected === today ? 'Today' : longDate(selected)} note={allDone ? 'All done' : undefined} />
              {occurrences.length > 0 ? (
                <List>
                  {occurrences.map((o) => (
                    <TaskRow
                      key={o.task.id}
                      title={o.task.title}
                      meta={metaOf(o)}
                      done={o.status === 'done'}
                      later={o.localDate > today}
                      onToggle={() => toggle(o.task.id, o.task.title, o.localDate, o.status === 'done')}
                      onOpen={() => open(`/tasks/task/${o.task.id}`)}
                    />
                  ))}
                </List>
              ) : (
                <Card style={styles.empty}>
                  <Text variant="headline" style={styles.center}>
                    Nothing planned
                  </Text>
                  {selected >= today ? (
                    <Text variant="footnote" tone="muted" style={styles.center}>
                      A new task starts on this day.
                    </Text>
                  ) : null}
                </Card>
              )}
              {selected > today && occurrences.length > 0 ? (
                <Text variant="footnote" tone="muted" style={styles.note}>
                  {selected <= addDays(today, 6)
                    ? `You can tick these on ${WEEKDAY_NAMES[weekdayIndex(selected)]}.`
                    : 'You can tick these when the day comes.'}
                </Text>
              ) : null}
            </View>
          </>
        )}
      </Screen>
      {moving && today ? <MoveSheet missed={moving} today={today} onClose={() => setMoving(null)} /> : null}
    </>
  );
}

const useStyles = createStyles(() => ({
  floating: { alignSelf: 'stretch', alignItems: 'flex-end', gap: theme.spacing.sm },
  news: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1 },
  section: { gap: theme.spacing.sm },
  empty: { paddingVertical: theme.spacing.xl },
  center: { textAlign: 'center' },
  note: { paddingHorizontal: theme.spacing.xs },
}));
