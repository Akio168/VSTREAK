import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { AssistantProvider, type AssistantSources } from '@/core/assistant/AssistantProvider';
import { AssistantScreen } from '@/core/assistant/AssistantScreen';
import type { AssistantClient, AssistantReply, ModuleTool, ModuleTools } from '@/core/assistant/types';

const mockDismissTo = jest.fn();
jest.mock('expo-router', () => {
  const Screen = ({ options }: { options: { headerRight?: () => React.ReactNode } }) => <>{options.headerRight?.()}</>;
  return { Stack: { Screen }, useLocalSearchParams: () => ({ from: 'money' }), useRouter: () => ({ dismissTo: mockDismissTo }) };
});
jest.mock('@/core/auth/AuthProvider', () => ({ useAuth: () => ({ session: { user: { id: 'u1' } } }) }));
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: { timezone: 'UTC' } }) }));

const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');

const parameters = { type: 'object', properties: {}, required: [], additionalProperties: false } as const;
const card = { icon: { ion: 'add' }, title: 'Lunch', detail: 'S$5.50' };
const tool = (name: string, prepare: ModuleTool['prepare']): ModuleTool => ({ name, description: name, parameters, prepare });
const remove = jest.fn(() => ({ ok: true, card, data: null, undo: () => ({ ok: true }) as const }) as const);
const tools = [
  tool('read', () => ({ kind: 'read', data: 1 })),
  tool('delete', () => ({ kind: 'ask', question: 'Delete this entry?', card, confirm: 'Delete entry', destructive: true, run: remove })),
];

const retryLoad = jest.fn();
function sources(over: Partial<ModuleTools> = {}): AssistantSources {
  return [
    {
      id: 'money',
      assistant: {
        suggestions: ['Add 5.50 for lunch'],
        start: { label: 'Add an entry', icon: { ion: 'add' }, route: '/money/add' },
        Tools: ({ children }) => <>{children({ ready: true, failed: false, retry: retryLoad, tools, ...over })}</>,
      },
    },
  ];
}

type Answer = Awaited<ReturnType<AssistantClient>>;
const says = (text: string, ...names: string[]): Answer => {
  const reply: AssistantReply = { text, toolCalls: names.map((name) => ({ id: name, name, arguments: {} })) };
  return { ok: true, reply };
};
/** Gives these answers in turn, then stays working. */
const client = (...answers: Answer[]): AssistantClient => async () => answers.shift() ?? new Promise<Answer>(() => {});

async function open(answer: AssistantClient | null, over?: Partial<ModuleTools>) {
  await render(
    <AssistantProvider sources={sources(over)} client={answer}>
      <AssistantScreen titles={{ money: 'Money' }} />
    </AssistantProvider>,
  );
}
const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => act(async () => void (await fireEvent.press(button(name))));
const type = (text: string) => fireEvent.changeText(screen.getByLabelText('Message'), text);
const send = async (text: string) => {
  await type(text);
  await press('Send');
};

beforeEach(() => jest.clearAllMocks());
afterEach(() => onlineManager.setOnline(true));

test('not connected: says so, has no field, and leaves for a form', async () => {
  await open(null);
  expect(screen.getByText('Not connected yet')).toBeTruthy();
  expect(screen.queryByLabelText('Message')).toBeNull();
  await press('Add an entry');
  expect(mockDismissTo).toHaveBeenCalledWith('/money/add', { withAnchor: true });
});

test('empty: a suggestion sends at once, and Stop takes the place of Send', async () => {
  await open(client());
  expect(screen.getByText('It can read and change your money.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'New chat' })).toBeNull();
  await press('Add 5.50 for lunch');
  expect(screen.getByLabelText('You: Add 5.50 for lunch')).toBeTruthy();
  expect(screen.getByText('Thinking…')).toBeTruthy();
  await press('Stop');
  expect(screen.queryByText('Thinking…')).toBeNull();
});

test('loading: Send waits', async () => {
  await open(client(), { ready: false });
  expect(screen.getByText('Loading your data…')).toBeTruthy();
  await type('Hi');
  expect(button('Send')).toBeDisabled();
});

test('load failed: offers to try again', async () => {
  await open(client(), { ready: false, failed: true });
  await press('Try again');
  expect(retryLoad).toHaveBeenCalled();
  expect(screen.queryByText('Loading your data…')).toBeNull();
});

test('offline: the draft is kept and Send is off', async () => {
  onlineManager.setOnline(false);
  await open(client());
  expect(screen.getByText('You are offline. The assistant needs a connection.')).toBeTruthy();
  expect(button('Add 5.50 for lunch')).toBeDisabled();
  await type('Hi');
  expect(button('Send')).toBeDisabled();
  expect(screen.getByLabelText('Message').props.value).toBe('Hi');
});

test('a risky change asks, is done with Undo, and each step is announced', async () => {
  await open(client(says('', 'read'), says('', 'delete'), says('Removed.')));
  await send('Delete lunch');
  expect(screen.getByLabelText('Message').props.value).toBe('');
  expect(screen.getByText('Delete this entry?')).toBeTruthy();
  expect(announce).toHaveBeenLastCalledWith('Delete this entry?, Lunch, S$5.50');
  expect(remove).not.toHaveBeenCalled();
  await press('Delete entry');
  expect(screen.getByText('Removed.')).toBeTruthy();
  expect(screen.getByText('Looked at Money')).toBeTruthy();
  expect(announce).toHaveBeenCalledWith('Removed.');
  await press('Undo, Lunch');
  expect(screen.getByText('Undone')).toBeTruthy();
  expect(announce).toHaveBeenLastCalledWith('Lunch, S$5.50, Undone');
});

test('cancelled, then New chat clears it', async () => {
  await open(client(says('', 'delete'), says('Left as it is.')));
  await send('Delete lunch');
  await press('Cancel');
  expect(screen.getByText('Cancelled')).toBeTruthy();
  await press('New chat');
  expect(screen.getByText('What can I help with?')).toBeTruthy();
});

test('no answer: says so, announces it and can try again', async () => {
  await open(client({ ok: false, reason: 'failed' }, says('Here.')));
  await send('Hi');
  expect(announce).toHaveBeenLastCalledWith('Couldn’t get an answer.');
  await press('Try again');
  expect(screen.getByText('Here.')).toBeTruthy();
});

test('a second failure is announced again', async () => {
  await open(client({ ok: false, reason: 'failed' }, { ok: false, reason: 'failed' }));
  await send('Hi');
  await press('Try again');
  expect(announce.mock.calls.filter(([text]) => text === 'Couldn’t get an answer.')).toHaveLength(2);
});

test('the daily limit offers no retry', async () => {
  await open(client({ ok: false, reason: 'limit' }));
  await send('Hi');
  expect(screen.getByText('You have reached today’s limit. Try again tomorrow.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
});
