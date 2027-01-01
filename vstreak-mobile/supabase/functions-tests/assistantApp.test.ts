// The app's conversation against the server's handler, with a stand-in for the model.
import type { ModelMessage, ModelToolCall, ToolDefinition } from '../functions/_shared/modelClient';
import { assistant } from '../functions/assistant/handler';
import { createTurn, type TurnEnv } from '@/core/assistant/turn';
import { defineTool } from '@/core/assistant/tool';
import type { AssistantReply, ModuleTool, Prepared } from '@/core/assistant/types';
import { icons } from '@/ui/Icon';

const card = { icon: icons.tasks, title: 'Read', detail: 'Today' };
const write: Prepared = {
  kind: 'run',
  question: 'Add this task?',
  card,
  confirm: 'Add task',
  destructive: false,
  run: () => ({ ok: true, card, data: { id: '1' }, undo: () => ({ ok: true }) }),
};
const tools: ModuleTool[] = [
  defineTool<Record<string, never>>('list_tasks', 'Tasks.', {}, [], () => ({ kind: 'read', data: { tasks: [] } })),
  defineTool<{ title: string }>('add_task', 'Adds.', { title: { type: 'string' } }, ['title'], () => write),
];

function connect(replies: { text?: string; toolCalls?: ModelToolCall[] }[]) {
  const seen: ModelMessage[][] = [];
  let ids = 0;
  const env: TurnEnv = {
    getTools: () => tools,
    getContext: () => ({ today: '2027-01-02', timeZone: 'Asia/Singapore', currency: 'SGD', screen: null }),
    client: async (request) => {
      const { status, body } = await assistant(JSON.stringify(request), {
        reserve: async () => 1,
        newId: () => `call-${++ids}`,
        log: () => {},
        ask: async (messages: ModelMessage[], _tools: ToolDefinition[]) => {
          seen.push(messages);
          const { text = '', toolCalls = [] } = replies.shift()!;
          return { ok: true, text, toolCalls };
        },
      });
      return status === 200 ? { ok: true, reply: body as AssistantReply } : { ok: false, reason: 'failed' };
    },
  };
  return { env, seen };
}

const call = (name: string, args = '{}') => ({ name, arguments: args });
const resultsIn = (messages: ModelMessage[]) =>
  messages.flatMap((m) => (m.role === 'tool' ? [JSON.parse(m.content).status as string] : []));

test('a read, then a write, then another message', async () => {
  const { env, seen } = connect([
    { toolCalls: [call('list_tasks')] },
    { toolCalls: [call('add_task', '{"title":"Read"}')] },
    { text: 'Added.' },
    { text: 'You are welcome.' },
  ]);
  const turn = createTurn();
  await turn.send('Add reading', env);
  await turn.send('Thanks', env);
  expect(turn.getState().status).toBe('idle');
  expect(resultsIn(seen[3])).toEqual(['ok', 'ok']);
});

test('wrong arguments and unknown tools come back to the model as refused', async () => {
  const { env, seen } = connect([
    { toolCalls: [call('add_task', '{"title":'), call('add_task', '{"titel":"x"}'), call('drop tables')] },
    { text: 'I could not do that.' },
  ]);
  const turn = createTurn();
  await turn.send('Add it', env);
  expect(turn.getState().status).toBe('idle');
  expect(resultsIn(seen[1])).toEqual(['refused', 'refused', 'refused']);
});

test('stopping while a question waits leaves a conversation the server accepts', async () => {
  const two = [call('add_task', '{"title":"A"}'), call('add_task', '{"title":"B"}')];
  const { env, seen } = connect([{ toolCalls: two }, { text: 'Fine.' }]);
  const turn = createTurn();
  await turn.send('Add two', env);
  turn.stop();
  await turn.send('Never mind', env);
  expect(turn.getState().status).toBe('idle');
  expect(resultsIn(seen[1]).sort()).toEqual(['declined', 'declined']);
});
