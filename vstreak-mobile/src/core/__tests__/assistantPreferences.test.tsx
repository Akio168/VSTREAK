import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { AssistantProvider, type AssistantSources } from '@/core/assistant/AssistantProvider';
import { AssistantScreen } from '@/core/assistant/AssistantScreen';
import { AssistantSettings } from '@/core/assistant/AssistantSettings';
import type { AssistantClient, AssistantRequest } from '@/core/assistant/types';
import { useAssistant } from '@/core/assistant/useAssistant';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@/core/supabase/client', () => ({ supabase: { functions: { invoke: jest.fn() } } }));

const mockBack = jest.fn();
jest.mock('expo-router', () => {
  const Screen = ({ options }: { options: { headerRight?: () => React.ReactNode } }) => <>{options.headerRight?.()}</>;
  return { Stack: { Screen }, useLocalSearchParams: () => ({ from: 'money' }), useRouter: () => ({ back: mockBack }) };
});
let mockUser: string | undefined;
let mockStatus: 'loading' | 'signedIn' | 'signedOut';
jest.mock('@/core/auth/AuthProvider', () => ({
  useAuth: () => ({ status: mockStatus, session: mockUser ? { user: { id: mockUser } } : null }),
}));
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: { timezone: 'UTC' } }) }));

const parameters = { type: 'object', properties: {}, required: [], additionalProperties: false } as const;
const mounted = jest.fn();
const source = (id: string): AssistantSources[number] => ({
  id,
  assistant: {
    suggestions: [`About ${id}`],
    icon: { ion: 'add' },
    Tools: ({ children }) => {
      mounted(id);
      const tool = { name: `${id}_tool`, description: id, parameters, prepare: () => ({ kind: 'read', data: 1 }) as const };
      return <>{children({ ready: true, failed: false, retry: jest.fn(), tools: [tool] })}</>;
    },
  },
});
const sources = [source('money'), source('tasks')];
const titles = { money: 'Money', tasks: 'Tasks' };
const modules = [
  { id: 'money', title: 'Money' },
  { id: 'tasks', title: 'Tasks' },
];

const requests: AssistantRequest[] = [];
const client: AssistantClient = async (request) => {
  requests.push(request);
  return { ok: true, reply: { text: 'Hello.', toolCalls: [] } };
};

function Count() {
  return <Text>{`messages: ${useAssistant().state.messages.length}`}</Text>;
}

const app = (show: 'assistant' | 'settings' | 'none') => (
  <AssistantProvider sources={sources} client={client}>
    <Count />
    {show === 'assistant' ? <AssistantScreen titles={titles} /> : null}
    {show === 'settings' ? <AssistantSettings modules={modules} /> : null}
  </AssistantProvider>
);
async function start(show: 'assistant' | 'settings' | 'none' = 'assistant') {
  const view = await render(app(show));
  return { show: (next: 'assistant' | 'settings' | 'none') => act(async () => view.rerender(app(next))) };
}
const press = (name: string) => act(async () => void (await fireEvent.press(screen.getByRole('button', { name }))));
const toggle = (name: string, on: boolean) =>
  act(async () => void (await fireEvent(screen.getByRole('switch', { name }), 'valueChange', on)));

// What was read from storage is remembered, so each test has a person of its own.
let person = 0;
beforeEach(async () => {
  jest.clearAllMocks();
  requests.length = 0;
  mockUser = `u${++person}`;
  mockStatus = 'signedIn';
});

test('before the first message it says what is sent and to whom, and loads nothing', async () => {
  await start();
  expect(screen.getByRole('header', { name: 'Before your first message' })).toBeTruthy();
  expect(
    screen.getByText(
      'Your messages, what the assistant looks up in Money and Tasks, the date, your time zone and currency, and the screen you opened it from.',
    ),
  ).toBeTruthy();
  expect(screen.getByText('DeepSeek, a company based in China.')).toBeTruthy();
  expect(screen.getByText('Chats are not stored. Turn Money or Tasks off in Settings to keep them out.')).toBeTruthy();
  expect(screen.queryByLabelText('Message')).toBeNull();
  expect(mounted).not.toHaveBeenCalled();
});

test('Not now closes the assistant, and the notice is there the next time', async () => {
  const { show } = await start();
  await press('Not now');
  expect(mockBack).toHaveBeenCalled();
  await show('none');
  await show('assistant');
  expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy();
});

test('Continue opens the conversation, and is remembered for this person only', async () => {
  const { show } = await start();
  await press('Continue');
  expect(screen.getByLabelText('Message')).toBeTruthy();
  expect(await AsyncStorage.getItem('assistantNotice')).toBe(mockUser);
  mockUser = `other-${person}`;
  await show('assistant');
  expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy();
});

test('signing out forgets the acceptance, loading the session does not', async () => {
  const { show } = await start();
  await press('Continue');
  const user = mockUser;
  mockUser = undefined;
  mockStatus = 'loading';
  await show('none');
  expect(await AsyncStorage.getItem('assistantNotice')).toBe(user);
  mockStatus = 'signedOut';
  await show('none');
  expect(await AsyncStorage.getItem('assistantNotice')).toBeNull();
  mockUser = user;
  mockStatus = 'signedIn';
  await show('assistant');
  expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy();
});

test('a module that is switched off gives no tools, loads nothing and is not named', async () => {
  const { show } = await start('settings');
  expect(screen.getByRole('switch', { name: 'Money' }).props.value).toBe(true);
  expect(screen.getByText('What the assistant can read and change. Changing either one clears the chat.')).toBeTruthy();
  await toggle('Money', false);
  expect(screen.getByRole('switch', { name: 'Money' }).props.value).toBe(false);
  await show('assistant');
  await press('Continue');
  expect(mounted).not.toHaveBeenCalledWith('money');
  expect(screen.getByText('It can read and change your tasks.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'About money' })).toBeNull();
  await press('About tasks');
  expect(requests[0].tools.map((t) => t.name)).toEqual(['tasks_tool']);
  // Opened from Money, which is off.
  expect(requests[0].screen).toBeNull();
});

test('with both off it says so and can still chat', async () => {
  const { show } = await start('settings');
  await toggle('Money', false);
  await toggle('Tasks', false);
  await show('assistant');
  await press('Continue');
  expect(screen.getByRole('header', { name: 'Money and Tasks are off' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /About/ })).toBeNull();
  expect(
    screen.getByText('The assistant can still chat, but cannot read or change anything. Turn them on in Settings.'),
  ).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Message'), 'Hi');
  await press('Send');
  expect(requests[0].tools).toEqual([]);
});

test('changing a switch clears the chat', async () => {
  const { show } = await start();
  await press('Continue');
  await press('About tasks');
  expect(screen.getByText('messages: 2')).toBeTruthy();
  await show('settings');
  await toggle('Tasks', false);
  expect(screen.getByText('messages: 0')).toBeTruthy();
});

test('a switch stays off for that person after signing out, and is on for the next one', async () => {
  const { show } = await start('settings');
  await toggle('Money', false);
  const user = mockUser;
  mockUser = undefined;
  mockStatus = 'signedOut';
  await show('none');
  mockUser = `next-${person}`;
  mockStatus = 'signedIn';
  await show('settings');
  expect(screen.getByRole('switch', { name: 'Money' }).props.value).toBe(true);
  mockUser = user;
  await show('settings');
  expect(screen.getByRole('switch', { name: 'Money' }).props.value).toBe(false);
});

test('the message field stops at what the server takes', async () => {
  await start();
  await press('Continue');
  expect(screen.getByLabelText('Message').props.maxLength).toBe(4000);
});

test('when what was chosen cannot be read, the notice shows and no module is used until it can', async () => {
  const getItem = jest.mocked(AsyncStorage.getItem);
  // The package's mock is a jest.fn already, which restoring would leave empty.
  const read = getItem.getMockImplementation()!;
  getItem.mockRejectedValue(new Error('disk'));
  const { show } = await start('none');
  await show('assistant');
  await press('Continue');
  expect(mounted).not.toHaveBeenCalled();
  getItem.mockImplementation(read);
  // Opening it again reads again.
  await show('none');
  await show('assistant');
  expect(mounted).toHaveBeenCalledWith('money');
});
