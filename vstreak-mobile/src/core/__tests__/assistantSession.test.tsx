import { act, render } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import { Text } from 'react-native';
import { AssistantProvider, type AssistantSources } from '@/core/assistant/AssistantProvider';
import { assistantClient } from '@/core/assistant/client';
import { ToolSources, type Tools } from '@/core/assistant/ToolSources';
import type { AssistantClient, AssistantRequest, ModuleTool, ModuleTools } from '@/core/assistant/types';
import { useAssistant } from '@/core/assistant/useAssistant';

let mockUser: string | undefined;
jest.mock('@/core/auth/AuthProvider', () => ({ useAuth: () => ({ session: mockUser ? { user: { id: mockUser } } : null }) }));
let mockProfile: { timezone: string; currency?: string } | undefined;
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: mockProfile }) }));

const parameters = { type: 'object', properties: {}, required: [], additionalProperties: false } as const;
const card = { icon: { ion: 'add' }, title: 'Thing', detail: '' };
const run = jest.fn(() => ({ ok: true, card, data: null, undo: null }) as const);
const tool = (name: string): ModuleTool => ({
  name,
  description: name,
  parameters,
  prepare: () => ({ kind: 'ask', question: 'Sure?', card, confirm: 'Yes', destructive: false, run }),
});

const mounted = jest.fn();
const source = (id: string, over: Partial<ModuleTools> = {}): AssistantSources[number] => ({
  id,
  assistant: {
    suggestions: [],
    start: { label: id, icon: { ion: 'add' }, route: `/${id}` },
    Tools: ({ children }) => {
      mounted(id);
      return <>{children({ ready: true, failed: false, retry: jest.fn(), tools: [tool(`${id}_tool`)], ...over })}</>;
    },
  },
});

let tools: Tools;
let assistant: ReturnType<typeof useAssistant>;
function Conversation() {
  assistant = useAssistant();
  return <Text>{assistant.state.status}</Text>;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = 'u1';
  mockProfile = { timezone: 'Asia/Singapore', currency: 'SGD' };
});
afterEach(() => onlineManager.setOnline(true));

async function start(sources: AssistantSources, client?: AssistantClient | null) {
  const tree = (open: boolean) => (
    <AssistantProvider sources={sources} client={client}>
      <Conversation />
      {open ? (
        <ToolSources screen="money">
          {(value) => {
            tools = value;
            return null;
          }}
        </ToolSources>
      ) : null}
    </AssistantProvider>
  );
  const view = await render(tree(true));
  return { show: (open = true) => act(async () => view.rerender(tree(open))) };
}

/** Asks about one call, then says it is done. */
function askingClient(name = 'a_tool') {
  const requests: AssistantRequest[] = [];
  const client: AssistantClient = async (request) => {
    requests.push(request);
    return { ok: true, reply: requests.length === 1 ? { text: '', toolCalls: [{ id: '1', name, arguments: {} }] } : { text: 'Done.', toolCalls: [] } };
  };
  return { client, requests };
}

test('there is no backend yet, so no module loads anything and nothing can be sent', async () => {
  expect(assistantClient).toBeNull();
  await start([source('a')]);
  expect(mounted).not.toHaveBeenCalled();
  expect(tools).toMatchObject({ ready: false, failed: false, tools: [] });
  expect(assistant.connected).toBe(false);
  await act(async () => {
    expect(assistant.send('hello')).toBe(false);
  });
  expect(assistant.state.messages).toEqual([]);
});

test('joins the tools of all modules and says whose they are', async () => {
  await start([source('a'), source('b')], askingClient().client);
  expect(tools.tools.map((t) => [t.name, t.module])).toEqual([
    ['a_tool', 'a'],
    ['b_tool', 'b'],
  ]);
  expect(tools).toMatchObject({ ready: true, failed: false });
});

test('two tools with the same name are refused', async () => {
  const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  await expect(start([source('a'), source('b', { tools: [tool('a_tool')] })], askingClient().client)).rejects.toThrow(
    'Two tools are called a_tool',
  );
  error.mockRestore();
});

test('waits for every module, and tries only the failed ones again', async () => {
  const good = jest.fn();
  const bad = jest.fn();
  await start([source('a', { retry: good }), source('b', { ready: false, failed: true, retry: bad })], askingClient().client);
  expect(tools).toMatchObject({ ready: false, failed: true });
  await act(async () => {
    expect(assistant.send('hello')).toBe(false);
  });
  tools.retry();
  expect(bad).toHaveBeenCalledTimes(1);
  expect(good).not.toHaveBeenCalled();
});

test('sends the day, the currency and the module it was opened from, asks, and carries on', async () => {
  const { client, requests } = askingClient();
  await start([source('a')], client);
  await act(async () => {
    expect(assistant.send('hello')).toBe(true);
  });
  expect(requests[0]).toMatchObject({ timeZone: 'Asia/Singapore', currency: 'SGD', screen: 'money', tools: [{ name: 'a_tool' }] });
  expect(requests[0].today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(assistant.state.status).toBe('asking');
  await act(async () => assistant.confirm('1'));
  expect(run).toHaveBeenCalledTimes(1);
  expect(assistant.state).toMatchObject({ status: 'idle' });
});

test('offline, nothing is sent', async () => {
  const { client, requests } = askingClient();
  onlineManager.setOnline(false);
  await start([source('a')], client);
  expect(assistant.online).toBe(false);
  await act(async () => {
    expect(assistant.send('hello')).toBe(false);
  });
  expect(requests).toEqual([]);
});

test('leaving the screen aborts the request and keeps the conversation', async () => {
  let signal!: AbortSignal;
  const { show } = await start([source('a')], (_, s) => {
    signal = s;
    return new Promise(() => undefined);
  });
  await act(async () => void assistant.send('hello'));
  expect(assistant.state.status).toBe('working');
  await show(false);
  expect(signal.aborted).toBe(true);
  expect(assistant.state).toMatchObject({ status: 'idle', messages: [{ text: 'hello' }] });
});

test('a waiting question stays when the screen is left, and can be answered when it is back', async () => {
  const { client } = askingClient();
  const { show } = await start([source('a')], client);
  await act(async () => void assistant.send('hello'));
  await show(false);
  expect(assistant.state.pending).toMatchObject({ callId: '1', stale: true });
  await act(async () => assistant.confirm('1'));
  expect(run).not.toHaveBeenCalled();
  await show();
  expect(assistant.state.pending).toMatchObject({ callId: '1', stale: false });
  await act(async () => assistant.confirm('1'));
  expect(run).toHaveBeenCalledTimes(1);
});

test('signing out clears the conversation, and the next person starts with none', async () => {
  const { client } = askingClient();
  const { show } = await start([source('a')], client);
  await act(async () => void assistant.send('hello'));
  mockUser = undefined;
  await show(false);
  expect(assistant.state).toMatchObject({ messages: [], pending: null, status: 'idle' });
  mockUser = 'u1';
  await show();
  expect(assistant.state.messages).toEqual([]);
});

test('an answer that arrives after signing out is dropped', async () => {
  let answer!: (value: Awaited<ReturnType<AssistantClient>>) => void;
  const { show } = await start([source('a')], () => new Promise((resolve) => (answer = resolve)));
  await act(async () => void assistant.send('hello'));
  mockUser = 'u2';
  await show();
  await act(async () => answer({ ok: true, reply: { text: 'late', toolCalls: [] } }));
  expect(assistant.state.messages).toEqual([]);
});
