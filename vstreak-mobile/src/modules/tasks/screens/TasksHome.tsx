import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View, type ScrollViewInstance } from 'react-native';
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
import { StreakFlame } from '@/modules/tasks/components/StreakFlame';
import { TaskRow, type MetaPart } from '@/modules/tasks/components/TaskRow';
import { UndoBar } from '@/modules/tasks/components/UndoBar';
import { useLevelNews } from '@/modules/tasks/components/useLevelNews';
import { useWaitingTasks } from '@/modules/tasks/components/useWaitingTasks';
import { useProgress } from '@/modules/tasks/hooks/useProgress';
import { useTaskActions } from '@/modules/tasks/hooks/useTaskActions';
import { useTasksLoad } from '@/modules/tasks/hooks/useTasksLoad';
import { useTaskState } from '@/modules/tasks/hooks/useTaskState';
import { missedTasks } from '@/modules/tasks/missed';
import { HISTORY_DAYS, occurrencesOn } from '@/modules/tasks/occurrences';
import { bonusText, flameFill, streakLine, todaySummary, weekMarks, winOf } from '@/modules/tasks/todayStreak';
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
import { useReduceMotion } from '@/ui/useReduceMotion';

const MODES: readonly { value: CalendarMode; label: string }[] = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
];
// A second press this soon is the same press: not an untick, and not a tick of what moved under the finger.
const TWICE_MS = 500;
// How long the winning moment lasts before it settles.
const WIN_MS = 1800;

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
  const [win, setWin] = useState<{ gain: number } | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const reduceMotion = useReduceMotion();

  useEffect(() => {
    if (!win) return;
    const timer = setTimeout(() => setWin(null), WIN_MS);
    return () => clearTimeout(timer);
  }, [win]);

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
    if (done) {
      report(reopenTask(taskId, localDate), `Unticked “${title}”`);
      return;
    }
    const result = completeTask(taskId, localDate);
    const won = result.ok && state && today ? winOf(state, result.value, today) : null;
    if (!won) {
      report(result, `Completed “${title}”`);
      return;
    }
    report(result, `${won.days} ${won.days === 1 ? 'day' : 'days'} · +${won.gain} XP`);
    setWin({ gain: won.gain });
    scroll.current?.scrollTo({ y: 0, animated: reduceMotion === false });
  };

  const ready = state && today && selected && first;
  const marks = ready ? weekMarks(state, calendarRows(mode, selected).flat().filter((d) => d !== null), today) : {};
  const summary = ready ? todaySummary(state, today) : null;
  const fill = summary ? flameFill(summary) : 0;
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

  const previous = ready ? pageTo(mode, selected, -1, first) : null;
  // The XP comes on its own. Waiting for it keeps the flame from pushing the list down under a finger.
  const loading = !ready || (!progress && !load.failed);

  return (
    <>
      <Screen
        home
        scrollRef={scroll}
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
        <ScreenHeader eyebrow={loading ? ' ' : longDate(today)} title="Tasks" onProfile={() => open('/settings')} onAssistant={() => open('/assistant?from=tasks')} />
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
        {loading ? (
          <LoadState failed={load.failed} what="tasks" retry={load.retry} />
        ) : (
          <>
            {progress && summary ? (
              <StreakFlame
                streak={progress.streak}
                xp={progress.xp}
                level={progress.level}
                fill={fill}
                line={streakLine(summary, progress.streak, state.tasks.length > 0)}
                progress={summary.total > 0 ? `${summary.done} of ${summary.total} done today` : null}
                win={fill === 'lit' ? win : null}
              />
            ) : null}
            <View style={styles.section}>
              {mode === 'month' ? <SegmentedControl label="Calendar" options={MODES} value={mode} onChange={setMode} /> : null}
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
              {mode === 'week' ? <LinkButton title="Month" centered onPress={() => setMode('month')} /> : null}
            </View>
          </>
        )}
        {!loading && !none ? (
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
              {/* Today's progress is the flame's to show. */}
              <SectionHeader
                title={selected === today ? 'Today' : longDate(selected)}
                note={allDone && selected !== today ? 'All done' : undefined}
              />
              {selected === today && summary && summary.total > 0 ? (
                <Text variant="footnote" tone="muted" style={styles.note}>
                  {bonusText(summary)}
                </Text>
              ) : null}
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
        ) : null}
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
