// The mic and reading aloud on the assistant's screen, with a stand-in for the phone.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, AppState, Linking, type AppStateStatus } from 'react-native';
import { AssistantProvider, type AssistantSources } from '@/core/assistant/AssistantProvider';
import { AssistantScreen } from '@/core/assistant/AssistantScreen';
import { AssistantSettings } from '@/core/assistant/AssistantSettings';
import { acceptNotice, forgetNotice, setReadAloud } from '@/core/assistant/preferences';
import type { RecognizerHandlers } from '@/core/assistant/recognizer';
import type { AssistantClient } from '@/core/assistant/types';
import type { Permission } from '@/core/usePermission';

let mockHandlers: RecognizerHandlers | undefined;
const mockRecognizer = {
  available: jest.fn(() => true),
  permission: jest.fn(async (): Promise<Permission> => 'granted'),
  ask: jest.fn(async (): Promise<Permission> => 'granted'),
  start: jest.fn(),
  stop: jest.fn(),
  abort: jest.fn(),
  listen: jest.fn((handlers: RecognizerHandlers) => {
    mockHandlers = handlers;
    return () => (mockHandlers = undefined);
  }),
};
const mockSpeaker = { speak: jest.fn(), stop: jest.fn() };
let mockPresent = true;
jest.mock('@/core/assistant/recognizer', () => ({
  get recognizer() {
    return mockPresent ? mockRecognizer : null;
  },
}));
jest.mock('@/core/assistant/speaker', () => ({
  get speaker() {
    return mockPresent ? mockSpeaker : null;
  },
}));
jest.mock('expo-router', () => {
  const Screen = ({ options }: { options: { headerRight?: () => React.ReactNode } }) => <>{options.headerRight?.()}</>;
  return { Stack: { Screen }, useLocalSearchParams: () => ({}), useRouter: () => ({ back: jest.fn() }) };
});
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@/core/supabase/client', () => ({ supabase: { functions: { invoke: jest.fn() } } }));
let mockUser: string | null = 'u1';
jest.mock('@/core/auth/AuthProvider', () => ({
  useAuth: () => ({
    status: mockUser ? 'signedIn' : 'signedOut',
    session: mockUser ? { user: { id: mockUser } } : null,
  }),
}));
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: { timezone: 'UTC' } }) }));

const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
const screenReader = jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled');
let appState: ((state: AppStateStatus) => void)[] = [];
jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
  appState.push(listener as (state: AppStateStatus) => void);
  return { remove: () => (appState = appState.filter((other) => other !== listener)) } as never;
});

const sources: AssistantSources = [
  {
    id: 'money',
    assistant: {
      suggestions: ['Add 5.50 for lunch'],
      icon: { ion: 'add' },
      Tools: ({ children }) => (
        <>{children({ ready: true, failed: false, retry: jest.fn(), tools: [] })}</>
      ),
    },
  },
];
const answers: AssistantClient = async () => ({ ok: true, reply: { text: 'Added.', toolCalls: [] } });

const tree = (client: AssistantClient) => (
  <AssistantProvider sources={sources} client={client}>
    <AssistantScreen titles={{ money: 'Money' }} />
  </AssistantProvider>
);
const open = (client: AssistantClient = answers) => render(tree(client));
const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => act(async () => void (await fireEvent.press(button(name))));
const field = () => screen.getByLabelText('Message');
const type = (text: string) => fireEvent.changeText(field(), text);
const phone = (what: (handlers: RecognizerHandlers) => void) => act(async () => what(mockHandlers!));
const speak = async () => {
  await press('Speak');
  await phone((h) => h.start());
};
const hear = (text: string) => phone((h) => h.result(text, false));
const send = async (text: string) => {
  await type(text);
  await press('Send');
};
const toBackground = () => act(async () => appState.forEach((listener) => listener('background')));

beforeEach(async () => {
  jest.clearAllMocks();
  mockPresent = true;
  mockUser = 'u1';
  appState = [];
  screenReader.mockResolvedValue(false);
  mockRecognizer.available.mockReturnValue(true);
  mockRecognizer.ask.mockResolvedValue('granted');
  await act(async () => {
    acceptNotice('u1');
    setReadAloud('u1', false);
  });
});

test('words appear in the field as they are said, and are sent only by Send', async () => {
  const client = jest.fn(answers);
  await open(client);
  await type('Add');
  await speak();
  expect(screen.getByText('Listening')).toBeTruthy();
  expect(screen.getByText('Tap the mic to finish.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Add 5.50 for lunch' })).toBeNull();
  await hear('5.50 for lunch');
  expect(field().props.value).toBe('Add 5.50 for lunch');
  expect(button('Send')).toBeDisabled();
  await press('Stop listening');
  expect(mockRecognizer.stop).toHaveBeenCalled();
  await phone((h) => h.result('5.50 for lunch', true));
  await phone((h) => h.end());
  expect(client).not.toHaveBeenCalled();
  await press('Send');
  expect(screen.getByLabelText('You: Add 5.50 for lunch')).toBeTruthy();
});

test('nothing heard: says so and announces it', async () => {
  await open();
  await speak();
  await phone((h) => h.end());
  expect(screen.getByText('Didn’t catch that. Tap the mic to try again.')).toBeTruthy();
  expect(announce).toHaveBeenLastCalledWith('Didn’t catch that. Tap the mic to try again.');
});

test('in a conversation the strip says that it is listening', async () => {
  await open();
  await send('Hi');
  await speak();
  expect(screen.getByText('Listening. Tap the mic to finish.')).toBeTruthy();
});

test('not allowed yet: offers to allow', async () => {
  mockRecognizer.ask.mockResolvedValue('askable');
  await open();
  await press('Speak');
  expect(screen.getByText('Speaking needs the microphone. Typing still works.')).toBeTruthy();
  mockRecognizer.ask.mockResolvedValue('granted');
  await press('Allow');
  expect(mockRecognizer.start).toHaveBeenCalled();
});

test('refused: the way is through Settings', async () => {
  const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  mockRecognizer.ask.mockResolvedValue('denied');
  await open();
  await press('Speak');
  expect(screen.getByText('Microphone is off for VSTREAK. Typing still works.')).toBeTruthy();
  expect(button('Voice input unavailable')).toBeTruthy();
  await press('Open Settings');
  expect(settings).toHaveBeenCalled();
});

test('no speech service: said on tap', async () => {
  mockRecognizer.available.mockReturnValue(false);
  await open();
  expect(screen.queryByText(/turn speech into text/)).toBeNull();
  await press('Voice input unavailable');
  expect(screen.getByText('This phone can’t turn speech into text. You can still type.')).toBeTruthy();
});

test.each([
  ['typing', async () => void (await type('Lunc'))],
  ['going to the background', toBackground],
])('%s stops the recording', async (_, stop) => {
  await open();
  await speak();
  await stop();
  expect(mockRecognizer.abort).toHaveBeenCalled();
  expect(button('Speak')).toBeTruthy();
});

test('New chat stops the recording', async () => {
  await open();
  await send('Hi');
  await speak();
  await press('New chat');
  expect(mockRecognizer.abort).toHaveBeenCalled();
  expect(screen.getByText('What can I help with?')).toBeTruthy();
});

test('sending a suggestion stops a recording that waits for the phone', async () => {
  let answer!: (p: Permission) => void;
  mockRecognizer.ask.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  await open();
  await press('Speak');
  await press('Add 5.50 for lunch');
  await act(async () => answer('granted'));
  expect(mockRecognizer.start).not.toHaveBeenCalled();
});

test('closing the screen stops the recording', async () => {
  const view = await open();
  await speak();
  await view.unmount();
  expect(mockRecognizer.abort).toHaveBeenCalled();
});

test('signing out stops the recording', async () => {
  const view = await open();
  await speak();
  mockUser = null;
  await view.rerender(tree(answers));
  expect(mockRecognizer.abort).toHaveBeenCalled();
});

test('without the native parts there is no mic, no switch and nothing about speech', async () => {
  mockPresent = false;
  await open();
  expect(screen.queryByRole('button', { name: 'Speak' })).toBeNull();
  await act(async () => forgetNotice());
  expect(screen.queryByText('If you speak')).toBeNull();
  await render(
    <AssistantProvider sources={sources}>
      <AssistantSettings modules={[{ id: 'money', title: 'Money' }]} />
    </AssistantProvider>,
  );
  expect(screen.getByRole('switch', { name: 'Money' })).toBeTruthy();
  expect(screen.queryByRole('switch', { name: 'Read aloud' })).toBeNull();
});

test('the notice says what happens to speech', async () => {
  await act(async () => forgetNotice());
  await open();
  expect(screen.getByText('If you speak')).toBeTruthy();
});

test('read aloud is off until switched on in Settings', async () => {
  await render(
    <AssistantProvider sources={sources}>
      <AssistantSettings modules={[{ id: 'money', title: 'Money' }]} />
    </AssistantProvider>,
  );
  expect(screen.getByRole('switch', { name: 'Read aloud' }).props.value).toBe(false);
  await fireEvent(screen.getByRole('switch', { name: 'Read aloud' }), 'valueChange', true);
  expect(screen.getByRole('switch', { name: 'Read aloud' }).props.value).toBe(true);
});

test('off: answers are not spoken', async () => {
  await open();
  await send('Hi');
  expect(screen.getByText('Added.')).toBeTruthy();
  expect(mockSpeaker.speak).not.toHaveBeenCalled();
});

describe('read aloud on', () => {
  beforeEach(() => act(async () => setReadAloud('u1', true)));

  const answered = async () => {
    const view = await open();
    await send('Hi');
    expect(mockSpeaker.speak).toHaveBeenCalledWith('Added.', expect.any(Function));
    expect(screen.getByText('Reading aloud')).toBeTruthy();
    return view;
  };
  const silenced = () => {
    expect(mockSpeaker.stop).toHaveBeenCalled();
    expect(screen.queryByText('Reading aloud')).toBeNull();
  };

  test('the strip goes when the voice is done', async () => {
    await answered();
    await act(async () => mockSpeaker.speak.mock.calls[0][1]());
    expect(screen.queryByText('Reading aloud')).toBeNull();
  });

  test('Stop silences it', async () => {
    await answered();
    await press('Stop reading');
    silenced();
  });

  test('a tap silences it', async () => {
    await answered();
    await fireEvent(screen.getByText('Added.'), 'touchEnd');
    silenced();
  });

  test('typing silences it', async () => {
    await answered();
    await type('a');
    silenced();
  });

  test('recording silences it first', async () => {
    await answered();
    await press('Speak');
    silenced();
    expect(mockSpeaker.stop.mock.invocationCallOrder[0]).toBeLessThan(mockRecognizer.start.mock.invocationCallOrder[0]);
  });

  test('closing silences it', async () => {
    const view = await answered();
    await view.unmount();
    expect(mockSpeaker.stop).toHaveBeenCalled();
  });

  test('the background silences it', async () => {
    await answered();
    await toBackground();
    silenced();
  });

  test('what was there when the screen opened is not read again', async () => {
    const view = await answered();
    await view.rerender(
      <AssistantProvider sources={sources} client={answers}>
        <></>
      </AssistantProvider>,
    );
    mockSpeaker.speak.mockClear();
    await view.rerender(tree(answers));
    expect(screen.getByText('Added.')).toBeTruthy();
    expect(mockSpeaker.speak).not.toHaveBeenCalled();
  });

  test('an answer that arrives while the phone asks for the microphone is not read into the recording', async () => {
    let reply!: (a: Awaited<ReturnType<AssistantClient>>) => void;
    let allow!: (p: Permission) => void;
    mockRecognizer.ask.mockReturnValue(new Promise((resolve) => (allow = resolve)));
    await open(() => new Promise((resolve) => (reply = resolve)));
    await send('Hi');
    await press('Speak');
    await act(async () => reply({ ok: true, reply: { text: 'Added.', toolCalls: [] } }));
    await act(async () => allow('granted'));
    expect(mockRecognizer.start).toHaveBeenCalled();
    silenced();
  });

  test('nothing is spoken over a screen reader', async () => {
    screenReader.mockResolvedValue(true);
    await open();
    await send('Hi');
    expect(screen.getByText('Added.')).toBeTruthy();
    expect(mockSpeaker.speak).not.toHaveBeenCalled();
  });

  test('a question is read, and what was there before is not', async () => {
    const card = { icon: { ion: 'add' }, title: 'Gym pass', detail: 'S$96' };
    const view = await open();
    await send('Hi');
    await view.unmount();
    mockSpeaker.speak.mockClear();
    const asks: AssistantSources = [
      {
        id: 'money',
        assistant: {
          suggestions: [],
          icon: { ion: 'add' },
          Tools: ({ children }) => (
            <>
              {children({
                ready: true,
                failed: false,
                retry: jest.fn(),
                tools: [
                  {
                    name: 'delete',
                    description: 'delete',
                    parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
                    prepare: () => ({
                      kind: 'ask',
                      question: 'Delete this entry?',
                      card,
                      confirm: 'Delete entry',
                      destructive: true,
                      run: jest.fn(),
                    }),
                  },
                ],
              })}
            </>
          ),
        },
      },
    ];
    await render(
      <AssistantProvider
        sources={asks}
        client={async () => ({ ok: true, reply: { text: '', toolCalls: [{ id: '1', name: 'delete', arguments: {} }] } })}
      >
        <AssistantScreen titles={{ money: 'Money' }} />
      </AssistantProvider>,
    );
    await send('Delete it');
    expect(mockSpeaker.speak.mock.calls.map(([text]) => text)).toEqual(['Delete this entry?, Gym pass, S$96']);
  });
});
