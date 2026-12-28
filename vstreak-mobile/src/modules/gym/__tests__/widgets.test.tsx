import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { MusclesWidget } from '@/modules/gym/widgets/MusclesWidget';
import { RecordsWidget } from '@/modules/gym/widgets/RecordsWidget';
import { TrainingWidget } from '@/modules/gym/widgets/TrainingWidget';
import { WeekWidget } from '@/modules/gym/widgets/WeekWidget';
import type { PrEvent } from '@/modules/gym/pr';
import type { AllTimeRecord } from '@/modules/gym/records';
import type { WeekDay } from '@/modules/gym/week';
import { MUSCLE_GROUPS, type MuscleGroup } from '@/ui/bodyGroups';

const mockPush = jest.fn();
const mockSummary = jest.fn();
const mockNumbers = jest.fn();
const mockMuscles = jest.fn();
const mockRecords = jest.fn();
const mockControls = jest.fn();
const mockCalories = jest.fn();
const mockHistory = jest.fn();
jest.mock('@/modules/gym/hooks/useWeekSummary', () => ({
  useWeekSummary: () => mockSummary(),
  useWeekNumbers: () => mockNumbers(),
  useTodayCalories: () => mockCalories(),
}));
jest.mock('@/modules/gym/hooks/useGymHistory', () => ({ useGymHistory: () => mockHistory() }));
jest.mock('@/modules/gym/hooks/useToday', () => ({ useToday: () => ({ today: '2026-12-23', nowMs: 0 }) }));
jest.mock('@/modules/gym/hooks/useMuscleWeek', () => ({ useMuscleWeek: () => mockMuscles() }));
jest.mock('@/modules/gym/hooks/useRecords', () => ({ useRecords: () => mockRecords() }));
jest.mock('@/modules/gym/hooks/useWorkoutControls', () => ({
  useWorkoutControls: (options: unknown) => mockControls(options),
}));
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: { timezone: 'UTC', weight_unit: 'kg' } }) }));
jest.mock('@/core/useNow', () => ({ useNow: () => new Date('2026-12-23T12:00:00.000Z') }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
// The 3D body has its own tests; here the flat figures stand for the map.
jest.mock('@/ui/body/BodyMap', () => ({ BodyMap: require('@/ui/body/FlatBody').FlatBody }));

// Wednesday 23 December 2026 is today.
const day = (date: number, over: Partial<WeekDay> = {}): WeekDay => ({
  localDate: `2026-12-${date}`,
  isToday: date === 23,
  isFuture: date > 23,
  workingSets: 0,
  durationMs: 0,
  topGroups: [],
  recordExerciseIds: [],
  ...over,
});
const days = [
  day(21, { workingSets: 18, durationMs: 52 * 60_000, topGroups: ['chest', 'upper_back'], recordExerciseIds: ['squat'] }),
  day(22),
  day(23, { workingSets: 1, durationMs: 0, topGroups: [] }),
  day(24),
  day(25),
  day(26),
  day(27),
];

const names: Record<string, string> = { bench: 'Bench press', squat: 'Back squat', pullup: 'Pull-up' };
const nameOf = (id: string) => names[id] ?? id;

const muscles = (trained: Partial<Record<MuscleGroup, number>>) => {
  const list = MUSCLE_GROUPS.map((group) => {
    const sets = trained[group] ?? 0;
    return { group, sets, level: sets > 0 ? 3 : 0 };
  }).sort((a, b) => b.sets - a.sets);
  return {
    list,
    levels: Object.fromEntries(list.map((m) => [m.group, m.level])),
    trained: list.some((m) => m.sets > 0),
  };
};

const weekPr: PrEvent = {
  kind: 'e1rm', setId: 's1', exerciseId: 'bench', localDate: '2026-12-22', weightKg: 82.5, reps: 5, value: 96, previous: 93,
};
const best = (exerciseId: string, over: Partial<AllTimeRecord> = {}): AllTimeRecord => ({
  exerciseId, localDate: '2026-11-09', weightKg: 150, reps: 3, e1rm: 165, ...over,
});
const point = (label: string, value: number) => ({ x: Date.parse(`${label}T00:00:00Z`), value, label });
const records = (week: PrEvent[] = [weekPr], allTime: AllTimeRecord[] = [best('bench')]) => ({
  week,
  allTime,
  nameOf,
  seriesOf: jest.fn(() => ({ kind: 'weighted', points: [point('2026-12-14', 90), point('2026-12-22', 96)] })),
});

const controls = (active: unknown) => ({ active, start: jest.fn(), logSet: jest.fn(), finish: jest.fn() });

beforeEach(() => {
  jest.clearAllMocks();
  mockSummary.mockReturnValue({ days, nameOf });
  mockNumbers.mockReturnValue({ workingSets: 46, kcal: 779.6, missing: 'none' });
  mockMuscles.mockReturnValue(muscles({ chest: 14, shoulders: 7 }));
  mockRecords.mockReturnValue(records());
  mockControls.mockReturnValue(controls(null));
  mockCalories.mockReturnValue({ kcal: 19.6, missing: 'none' });
  mockHistory.mockReturnValue({ data: [{ localDate: '2026-12-21' }] });
});

const button = (name: string | RegExp) => screen.getByRole('button', { name });

test.each([
  ['week', WeekWidget, () => mockSummary.mockReturnValue(null)],
  ['training', TrainingWidget, () => mockControls.mockReturnValue(controls(undefined))],
  ['muscles', MusclesWidget, () => mockMuscles.mockReturnValue(null)],
  ['records', RecordsWidget, () => mockRecords.mockReturnValue(null)],
])('the %s widget says it is loading', async (_name, Widget, unload) => {
  unload();
  await render(<Widget />);
  expect(screen.getByText('Loading…')).toBeTruthy();
});

describe('week', () => {
  test('starts on today, whose details Training shows', async () => {
    await render(<WeekWidget />);
    expect(screen.queryByText('1 set')).toBeNull();
    expect(button('Wednesday 23 December, today, 1 set').props.accessibilityState).toEqual({ selected: true });
  });

  test('every day is a button of at least 44 pt that says what it holds', async () => {
    await render(<WeekWidget />);
    expect(screen.getAllByRole('button')).toHaveLength(7);
    for (const b of screen.getAllByRole('button')) expect(StyleSheet.flatten(b.props.style).minHeight).toBeGreaterThanOrEqual(44);
    expect(button('Monday 21 December, 18 sets')).toBeTruthy();
    expect(button('Tuesday 22 December, rest day')).toBeTruthy();
    expect(button('Thursday 24 December, still to come')).toBeTruthy();
  });

  test('pressing a day shows its details', async () => {
    await render(<WeekWidget />);
    await fireEvent.press(button('Monday 21 December, 18 sets'));
    expect(screen.getByText('Monday')).toBeTruthy();
    expect(screen.getByText('Chest and upper back · 18 sets · 52 min')).toBeTruthy();
    expect(screen.getByText('Back squat record')).toBeTruthy();
    expect(button('Monday 21 December, 18 sets').props.accessibilityState).toEqual({ selected: true });

    await fireEvent.press(button('Tuesday 22 December, rest day'));
    expect(screen.getByText('Rest day')).toBeTruthy();
    await fireEvent.press(button('Friday 25 December, still to come'));
    expect(screen.getByText('Still to come')).toBeTruthy();
  });

  test('marks the trained days, and keeps today edged while another day is chosen', async () => {
    await render(<WeekWidget />);
    await fireEvent.press(button('Monday 21 December, 18 sets'));
    const colour = (date: string) => StyleSheet.flatten(screen.getByTestId(`dot-${date}`).props.style).backgroundColor;
    expect(colour('2026-12-21')).toBeDefined();
    expect(colour('2026-12-22')).toBeUndefined();
    const edge = (name: string) => StyleSheet.flatten(button(name).props.style).borderColor;
    expect(edge('Wednesday 23 December, today, 1 set')).not.toBe('transparent');
    expect(edge('Tuesday 22 December, rest day')).toBe('transparent');
  });
});

describe('training', () => {
  test("shows today's training and the sets of the week", async () => {
    mockSummary.mockReturnValue({
      days: days.map((d) => (d.isToday ? { ...d, workingSets: 3, durationMs: 4 * 60_000, topGroups: ['upper_back'] } : d)),
      nameOf,
    });
    await render(<TrainingWidget />);
    expect(screen.getByText('21 sets this week')).toBeTruthy();
    await fireEvent.press(button('Upper back, Today · 3 sets · 4 min · 20 kcal'));
    expect(mockPush).toHaveBeenCalledWith('/gym/history', { withAnchor: true });
    expect(screen.queryByText(/approximate/)).toBeNull();
  });

  test('offers to start a workout, saying when the last one was', async () => {
    const idle = controls(null);
    mockControls.mockReturnValue(idle);
    await render(<TrainingWidget />);
    await fireEvent.press(button('Start workout, Last trained: Monday'));
    expect(idle.start).toHaveBeenCalled();
    expect(mockControls).toHaveBeenCalledWith({ fromOtherTab: true });
  });

  test('shows the workout in progress', async () => {
    mockControls.mockReturnValue(controls({ id: 'w', startedAt: '2026-12-23T11:00:00.000Z' }));
    await render(<TrainingWidget />);
    expect(screen.getByText('Workout in progress')).toBeTruthy();
    expect(screen.queryByText('Start workout')).toBeNull();
  });

  test('asks for a bodyweight instead of showing calories', async () => {
    mockNumbers.mockReturnValue({ workingSets: 46, kcal: 0, missing: 'all' });
    mockCalories.mockReturnValue({ kcal: 0, missing: 'all' });
    await render(<TrainingWidget />);
    expect(screen.queryByText(/kcal/)).toBeNull();
    await fireEvent.press(button(/^Add your bodyweight/));
    expect(mockPush).toHaveBeenCalledWith('/body-stats');
  });

  test('notes workouts that could not be counted', async () => {
    mockNumbers.mockReturnValue({ workingSets: 46, kcal: 300, missing: 'some' });
    await render(<TrainingWidget />);
    expect(screen.getByText('Some workouts are not counted in calories')).toBeTruthy();
  });
});

describe('muscles', () => {
  const list = () => button('Show intensity by muscle');

  test('has the list closed at first and sums it up', async () => {
    await render(<MusclesWidget />);
    expect(screen.queryByRole('button', { name: 'Chest, 14 sets' })).toBeNull();
    await fireEvent.press(list());
    expect(screen.getByText('Chest worked hardest · 12 muscles not yet')).toBeTruthy();
    await fireEvent.press(button('Hide intensity by muscle'));
    expect(screen.queryByRole('button', { name: 'Chest, 14 sets' })).toBeNull();
  });

  test('pressing a muscle selects it on the body, and again clears it', async () => {
    await render(<MusclesWidget />);
    await fireEvent.press(list());
    await fireEvent.press(button('Shoulders, 7 sets'));
    expect(button('Shoulders, 7 sets').props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByText('Shoulders · 7 sets this week')).toBeTruthy();
    expect(screen.getByLabelText(/Selected: Shoulders, 7 sets\./)).toBeTruthy();

    await fireEvent.press(button('Shoulders, 7 sets'));
    expect(button('Shoulders, 7 sets').props.accessibilityState).toEqual({ selected: false });
    expect(screen.queryByLabelText(/Selected:/)).toBeNull();
    expect(screen.getByText('Tap a muscle to see its sets.')).toBeTruthy();
  });

  test('bars are relative to the hardest group, and the note explains the counting', async () => {
    await render(<MusclesWidget />);
    await fireEvent.press(list());
    const width = (group: string) => StyleSheet.flatten(screen.getByTestId(`bar-${group}`).props.style).width;
    expect([width('chest'), width('shoulders'), width('calves')]).toEqual(['100%', '50%', '0%']);
    expect(screen.getByText('Counted in working sets. Helper muscles count for part of a set.')).toBeTruthy();
  });

  test('says so when there are no sets this week', async () => {
    mockMuscles.mockReturnValue(muscles({}));
    await render(<MusclesWidget />);
    await fireEvent.press(list());
    expect(screen.getByText('No sets yet this week')).toBeTruthy();
  });

  test('names no hardest muscle when the sets could not be assigned', async () => {
    mockMuscles.mockReturnValue({ ...muscles({}), trained: true });
    await render(<MusclesWidget />);
    await fireEvent.press(list());
    expect(screen.queryByText(/worked hardest/)).toBeNull();
    expect(screen.queryByText('No sets yet this week')).toBeNull();
  });
});

describe('records', () => {
  test('switches between this week and all-time', async () => {
    await render(<RecordsWidget />);
    expect(button('Bench press, Yesterday, 82.5 kg × 5, est. 1RM +3 kg')).toBeTruthy();
    await fireEvent.press(button('All-time best'));
    expect(button('Bench press, 9 November, 150 kg × 3, est. 1RM 165 kg')).toBeTruthy();
    expect(screen.queryByText('82.5 kg × 5')).toBeNull();
  });

  test('shows five all-time rows, then all of them', async () => {
    const many = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => best(id));
    mockRecords.mockReturnValue(records([], many));
    await render(<RecordsWidget />);
    await fireEvent.press(button('All-time best'));
    expect(screen.getAllByText('150 kg × 3')).toHaveLength(5);
    await fireEvent.press(button('Show all'));
    expect(screen.getAllByText('150 kg × 3')).toHaveLength(7);
    expect(screen.queryByText('Show all')).toBeNull();
  });

  test('has no Show all for five rows or fewer', async () => {
    await render(<RecordsWidget />);
    await fireEvent.press(button('All-time best'));
    expect(screen.queryByText('Show all')).toBeNull();
  });

  test('a row opens to its chart, which is only worked out then', async () => {
    const data = records();
    mockRecords.mockReturnValue(data);
    await render(<RecordsWidget />);
    expect(data.seriesOf).not.toHaveBeenCalled();
    await fireEvent.press(button(/^Bench press/));
    expect(data.seriesOf).toHaveBeenCalledWith('bench');
    expect(screen.getByLabelText(/^Estimated 1RM rose from 90 kg to 96 kg/)).toBeTruthy();

    // The same exercise in the other list starts closed.
    await fireEvent.press(button('All-time best'));
    expect(button(/^Bench press/).props.accessibilityState).toEqual({ expanded: false });
  });

  test('says when there are no records this week', async () => {
    mockRecords.mockReturnValue(records([]));
    await render(<RecordsWidget />);
    expect(screen.getByText('No PRs yet this week.')).toBeTruthy();
  });

  test('invites the first set when there are no records at all', async () => {
    mockRecords.mockReturnValue(records([], []));
    await render(<RecordsWidget />);
    expect(screen.getByText('Log your first set to see your bests.')).toBeTruthy();
    await fireEvent.press(button('All-time best'));
    expect(screen.getByText('Log your first set to see your bests.')).toBeTruthy();
  });
});
