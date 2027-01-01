import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, Platform, type AlertButton } from 'react-native';
import { entry } from '@/modules/money/fixtures';
import { AllEntries } from '@/modules/money/screens/AllEntries';
import { BudgetForm } from '@/modules/money/screens/BudgetForm';
import { EntryForm } from '@/modules/money/screens/EntryForm';
import { MoneyHome } from '@/modules/money/screens/MoneyHome';
import type { Budget, Entry } from '@/modules/money/types';

const mockPush = jest.fn();
const mockBack = jest.fn();
let mockParams: { id?: string } = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack }),
  useLocalSearchParams: () => mockParams,
  usePreventRemove: () => () => undefined,
  Stack: { Screen: () => null },
}));
// The props of the date picker, while one is on the screen.
let mockPicker: any;
jest.mock('@expo/ui/community/datetime-picker', () => (props: unknown) => {
  const { useEffect } = require('react');
  mockPicker = props;
  useEffect(
    () => () => {
      mockPicker = undefined;
    },
    [],
  );
  return null;
});
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('@/ui/useLargeText', () => ({ useLargeText: () => false }));
jest.mock('@/core/useToday', () => ({ useToday: () => ({ today: '2026-12-28' }) }));
const mockProfile = jest.fn();
jest.mock('@/core/profile/profile', () => ({ useProfile: () => mockProfile() }));
const mockEntries = jest.fn();
jest.mock('@/modules/money/hooks/useEntries', () => ({ useEntries: () => mockEntries() }));
const mockBudgets = jest.fn();
jest.mock('@/modules/money/hooks/useBudgets', () => ({ useBudgets: () => mockBudgets() }));
const mockActions = { addEntry: jest.fn(), editEntry: jest.fn(), deleteEntry: jest.fn(), setBudget: jest.fn() };
jest.mock('@/modules/money/hooks/useMoneyActions', () => ({ useMoneyActions: () => mockActions }));
let mockPaused = 0;
let mockWaiting = new Set<string>();
jest.mock('@/core/offline/syncStatus', () => ({
  useSyncStatus: () => ({ pending: mockPaused, paused: mockPaused }),
  usePendingRowIds: () => mockWaiting,
}));

const query = <T,>(data: T | undefined, over: object = {}) => ({
  data,
  isError: false,
  fetchStatus: 'idle',
  refetch: jest.fn(),
  ...over,
});
const load = (entries: Entry[] | undefined, budgets: Budget[] | undefined = [], over: object = {}) => {
  mockEntries.mockReturnValue(query(entries, over));
  mockBudgets.mockReturnValue(query(budgets));
};
const budget = (monthlyMinor: number | null): Budget => ({ currency: 'SGD', monthlyMinor });
const spent = [
  entry('a', { amountMinor: 550, title: 'Chicken rice', source: 'meal' }),
  entry('b', { amountMinor: 9600, title: 'Gym pass', category: 'health', localDate: '2026-12-26' }),
  entry('c', { kind: 'income', category: 'salary', amountMinor: 180000, localDate: '2026-12-25' }),
];
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);
const amountField = 'Amount in Singapore dollar';

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockPaused = 0;
  mockWaiting = new Set();
  mockProfile.mockReturnValue(query({ currency: 'SGD', timezone: 'UTC' }));
  for (const action of Object.values(mockActions)) action.mockReturnValue({ ok: true });
});

describe('Money screen', () => {
  test('shows what is left, the pace, the categories and the newest entries', async () => {
    load(spent, [budget(90000)]);
    await render(<MoneyHome />);
    expect(screen.getByText('December 2026')).toBeTruthy();
    expect(screen.getByLabelText('Left to spend S$798.50')).toBeTruthy();
    expect(screen.getByLabelText('Earned S$1,800')).toBeTruthy();
    expect(screen.getByLabelText('Spent S$101.50')).toBeTruthy();
    expect(screen.getByText('S$711.40 under pace')).toBeTruthy();
    expect(screen.getByLabelText('Health S$96')).toBeTruthy();
    await press('Chicken rice, S$5.50, Today · From your meal log');
    expect(mockPush).toHaveBeenCalledWith('/money/entry/a');
    expect(screen.getByRole('button', { name: 'Salary, +S$1,800, 25 Dec · Salary' })).toBeTruthy();
    await press('All entries');
    await press('Monthly budget, S$900');
    await press('Add entry');
    expect(mockPush.mock.calls.slice(1)).toEqual([['/money/all'], ['/money/budget'], ['/money/add']]);
  });

  test('over budget says so in words, and longer periods have no budget or pace', async () => {
    load(spent, [budget(9000)]);
    await render(<MoneyHome />);
    expect(screen.getByLabelText('Over budget by S$11.50')).toBeTruthy();
    expect(screen.getByText('S$20.21 over pace')).toBeTruthy();
    await press('6 months');
    expect(screen.getByLabelText('Earned minus spent S$1,698.50')).toBeTruthy();
    expect(screen.queryByText('This month’s pace')).toBeNull();
    expect(screen.queryByRole('button', { name: /budget/ })).toBeNull();
  });

  test('without a budget it shows what was spent and offers one, with no pace', async () => {
    load(spent);
    await render(<MoneyHome />);
    expect(screen.getByLabelText('Spent this month S$101.50')).toBeTruthy();
    expect(screen.queryByText('Spent')).toBeNull();
    expect(screen.queryByText('This month’s pace')).toBeNull();
    await press('Set a monthly budget');
    expect(mockPush).toHaveBeenCalledWith('/money/budget');
  });

  test('income only says that nothing was spent', async () => {
    load([spent[2]]);
    await render(<MoneyHome />);
    expect(screen.getByText('No spending this month.')).toBeTruthy();
  });

  test('nothing logged invites a first entry, with no figures', async () => {
    load([]);
    await render(<MoneyHome />);
    expect(screen.getByText('Nothing logged yet')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Set a monthly budget' })).toBeTruthy();
    expect(screen.queryByText('S$0')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Month' })).toBeNull();
  });

  test('loading shows no zeros and no empty state', async () => {
    load(undefined, undefined);
    await render(<MoneyHome />);
    expect(screen.getByText('Loading…')).toBeTruthy();
    expect(screen.queryByText('Nothing logged yet')).toBeNull();
    expect(screen.queryByText(/S\$/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Add entry' })).toBeTruthy();
  });

  test.each([
    ['failed', { isError: true }],
    ['offline with nothing saved', { fetchStatus: 'paused' }],
  ])('%s offers to try again', async (_, over) => {
    load(undefined, [], over);
    await render(<MoneyHome />);
    expect(screen.getByText('Couldn’t load your money')).toBeTruthy();
    await press('Try again');
    expect(mockEntries.mock.results.at(-1)!.value.refetch).toHaveBeenCalled();
  });

  test('a failed refresh keeps what is saved and says so', async () => {
    load(spent, [], { isError: true });
    await render(<MoneyHome />);
    expect(screen.getByText('Couldn’t refresh. Showing what is saved.')).toBeTruthy();
    expect(screen.getByLabelText('Spent this month S$101.50')).toBeTruthy();
    await press('Retry');
    expect(mockEntries.mock.results.at(-1)!.value.refetch).toHaveBeenCalled();
  });

  test('marks entries waiting to sync and counts other currencies without adding them', async () => {
    mockPaused = 1;
    mockWaiting = new Set(['a']);
    load([...spent, entry('m', { currency: 'MYR', amountMinor: 1200 })]);
    await render(<MoneyHome />);
    expect(screen.getByText('1 change waiting for connection')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Chicken rice.*Waiting to sync/ })).toBeTruthy();
    expect(screen.getByText('1 entry in another currency is not counted.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /RM 12/ })).toBeTruthy();
    expect(screen.getByLabelText('Spent this month S$101.50')).toBeTruthy();
  });
});

describe('adding and editing', () => {
  const save = () => screen.getByRole('button', { name: /^Save/ });

  test('Save is off until there is an amount and a category, repeats the amount, and saves once', async () => {
    load([]);
    await render(<EntryForm />);
    expect(save().props.accessibilityState.disabled).toBe(true);
    await type(amountField, '12.5');
    expect(save().props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByRole('radio', { name: 'Food' }));
    await fireEvent.press(save());
    await fireEvent.press(save());
    expect(save().props.accessibilityLabel).toBe('Save S$12.50');
    expect(mockActions.addEntry.mock.calls).toEqual([
      [{ kind: 'expense', amountMinor: 1250, category: 'food', title: '', localDate: '2026-12-28' }],
    ]);
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  test('income has its own categories, and an expense category does not carry over', async () => {
    load([]);
    await render(<EntryForm />);
    await type(amountField, '5');
    await fireEvent.press(screen.getByRole('radio', { name: 'Food' }));
    await press('Income');
    expect(screen.queryByRole('radio', { name: 'Food' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Salary' })).toBeTruthy();
    expect(save().props.accessibilityState.disabled).toBe(true);
  });

  test('a refused amount says why, and a half typed one says nothing', async () => {
    load([]);
    await render(<EntryForm />);
    await type(amountField, '12.5555');
    expect(screen.getByText('Use at most 2 decimal places.')).toBeTruthy();
    await type(amountField, '0.');
    expect(screen.queryByText(/decimal places|above zero/)).toBeNull();
    expect(save().props.accessibilityState.disabled).toBe(true);
  });

  test('a refusal from the action is shown and the form stays', async () => {
    load([]);
    mockActions.addEntry.mockReturnValue({ ok: false, message: 'Your settings are still loading.' });
    await render(<EntryForm />);
    await type(amountField, '5');
    await fireEvent.press(screen.getByRole('radio', { name: 'Food' }));
    await fireEvent.press(save());
    expect(screen.getByText('Your settings are still loading.')).toBeTruthy();
    expect(mockBack).not.toHaveBeenCalled();
  });

  test('editing sends only what changed, so an unknown category stays', async () => {
    mockParams = { id: 'x' };
    load([entry('x', { amountMinor: 550, category: 'pets', source: 'meal' })]);
    await render(<EntryForm />);
    expect(screen.getByRole('radio', { name: 'Other' }).props.accessibilityState.checked).toBe(true);
    expect(screen.getByText('From your meal log')).toBeTruthy();
    await type(amountField, '6');
    await fireEvent.press(save());
    expect(mockActions.editEntry.mock.calls[0][1]).toEqual({ amountMinor: 600 });
  });

  test('deleting asks first', async () => {
    mockParams = { id: 'b' };
    load(spent);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await render(<EntryForm />);
    await press('Delete entry');
    expect(alert.mock.calls[0].slice(0, 2)).toEqual(['Delete this entry?', 'Gym pass, S$96.']);
    expect(mockActions.deleteEntry).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0][2] as AlertButton[];
    await act(async () => buttons[1].onPress!());
    expect(mockActions.deleteEntry).toHaveBeenCalledWith(spent[1]);
    expect(mockBack).toHaveBeenCalledTimes(1);
    alert.mockRestore();
  });

  test('an entry that is gone says so', async () => {
    mockParams = { id: 'zz' };
    load(spent);
    await render(<EntryForm />);
    expect(screen.getByText('Entry not found.')).toBeTruthy();
  });
});

describe('the date and the currency of an entry', () => {
  const day = (date: Date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()];
  const pick = (date: Date) => act(async () => mockPicker.onValueChange({}, date));
  const fill = async () => {
    await type(amountField, '5');
    await fireEvent.press(screen.getByRole('radio', { name: 'Food' }));
  };
  const saved = () => fireEvent.press(screen.getByRole('button', { name: 'Save S$5' }));
  afterEach(() => jest.restoreAllMocks());

  test('iOS has the picker in the row, from the first loaded day to today', async () => {
    load([]);
    await render(<EntryForm />);
    expect(day(mockPicker.value)).toEqual([2026, 12, 28]);
    expect(day(mockPicker.minimumDate)).toEqual([2026, 1, 1]);
    expect(day(mockPicker.maximumDate)).toEqual([2026, 12, 28]);
    await fill();
    await pick(new Date(2026, 11, 26, 12));
    await saved();
    expect(mockActions.addEntry.mock.calls[0][0].localDate).toBe('2026-12-26');
  });

  test('Android opens a dialog from the row, and closing it keeps the date', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    load([]);
    await render(<EntryForm />);
    expect(mockPicker).toBeUndefined();
    await press('Date, Today');
    await act(async () => mockPicker.onDismiss());
    expect(mockPicker).toBeUndefined();
    await press('Date, Today');
    await pick(new Date(2026, 11, 2, 12));
    expect(mockPicker).toBeUndefined();
    expect(screen.getByRole('button', { name: 'Date, 2 December 2026' })).toBeTruthy();
  });

  test('an entry is edited in its own currency, whatever the setting', async () => {
    mockParams = { id: 'y' };
    load([entry('y', { currency: 'JPY', amountMinor: 1200 })]);
    await render(<EntryForm />);
    expect(screen.getByLabelText('Amount in Japanese yen').props.value).toBe('1200');
    await type('Amount in Japanese yen', '1500');
    await press('Save ¥1,500');
    expect(mockActions.editEntry.mock.calls[0][1]).toEqual({ amountMinor: 1500 });
  });
});

describe('budget', () => {
  test('shows the stored budget, changes it and removes it', async () => {
    load([], [budget(90000)]);
    await render(<BudgetForm />);
    expect(screen.getByLabelText(amountField).props.value).toBe('900');
    await type(amountField, '950');
    await press('Save S$950');
    expect(mockActions.setBudget).toHaveBeenCalledWith(95000);
  });

  test('can be removed', async () => {
    load([], [budget(90000)]);
    await render(<BudgetForm />);
    await press('Remove budget');
    expect(mockActions.setBudget).toHaveBeenCalledWith(null);
  });

  test('has no empty field before the budgets have loaded', async () => {
    mockEntries.mockReturnValue(query([]));
    mockBudgets.mockReturnValue(query(undefined));
    await render(<BudgetForm />);
    expect(screen.getByText('Loading…')).toBeTruthy();
    expect(screen.queryByLabelText(amountField)).toBeNull();
  });
});

describe('all entries', () => {
  test('lists every entry under its month', async () => {
    load([...spent, entry('n', { localDate: '2026-11-18', category: 'study' })]);
    await render(<AllEntries />);
    expect(screen.getByRole('header', { name: 'December 2026' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'November 2026' })).toBeTruthy();
    await press(/Study/);
    expect(mockPush).toHaveBeenCalledWith('/money/entry/n');
  });

  test('says when there are none', async () => {
    load([]);
    await render(<AllEntries />);
    expect(screen.getByText('No entries')).toBeTruthy();
  });

  test('a failed refresh keeps the list and says so', async () => {
    load(spent, [], { isError: true });
    await render(<AllEntries />);
    expect(screen.getByText('Couldn’t refresh. Showing what is saved.')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'December 2026' })).toBeTruthy();
    await press('Retry');
    expect(mockEntries.mock.results.at(-1)!.value.refetch).toHaveBeenCalled();
  });
});

test('the assistant button opens the assistant from Money', async () => {
  await render(<MoneyHome />);
  await fireEvent.press(screen.getByRole('button', { name: 'Assistant' }));
  expect(mockPush).toHaveBeenCalledWith('/assistant?from=money');
});
