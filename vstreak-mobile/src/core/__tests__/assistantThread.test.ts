import { spoken, thread, workingText } from '@/core/assistant/thread';
import type { TurnState } from '@/core/assistant/turn';
import type { Message, ToolStatus } from '@/core/assistant/types';

const titlesOf = (names: string[]) => [...new Set(names.map((n) => (n.startsWith('money') ? 'Money' : 'Tasks')))];
const card = { icon: { ion: 'add' }, title: 'Lunch', detail: 'S$5.50' };
const empty: TurnState = { messages: [], status: 'idle', failure: null, canRetry: false, pending: null, cards: {}, undos: {}, notes: {} };

const user: Message = { role: 'user', id: 'u', text: 'Hi' };
const answer = (id: string, text: string, ...calls: [string, string][]): Message => ({
  role: 'assistant',
  id,
  text,
  toolCalls: calls.map(([callId, name]) => ({ id: callId, name, arguments: {} })),
});
const result = (callId: string, status: ToolStatus, content = 'null'): Message => ({
  role: 'tool',
  id: `r${callId}`,
  callId,
  status,
  content,
});

test('an answer says once what was read for it', () => {
  const messages = [user, answer('a', '', ['1', 'money_read'], ['2', 'task_read']), result('1', 'ok'), result('2', 'ok'), answer('b', 'Done')];
  expect(thread({ ...empty, messages }, titlesOf)).toEqual([
    { kind: 'person', key: 'u', text: 'Hi' },
    { kind: 'answer', key: 'b', text: 'Done', used: 'Looked at Money and Tasks' },
  ]);
});

test('with no module to name, it does not say it looked', () => {
  const messages = [user, answer('a', '', ['1', 'money_read']), result('1', 'ok'), answer('b', 'Done')];
  expect(thread({ ...empty, messages }, () => [])[1]).toMatchObject({ used: null });
});

test.each([
  ['ok', null, null],
  ['undone', 'Undone', null],
  ['declined', 'Cancelled', null],
  ['refused', 'Not done', 'It changed'],
] as const)('a card whose call is %s says so', (status, outcome, note) => {
  const messages = [user, answer('a', 'Added.', ['1', 'money_log']), result('1', status, '{"message":"It changed"}')];
  const items = thread({ ...empty, messages, cards: { 1: card } }, titlesOf);
  expect(items[2]).toMatchObject({ kind: 'result', outcome, note, undo: false });
});

test('calls without a card leave no trace unless they read, and a waiting one asks', () => {
  const messages = [user, answer('a', '', ['1', 'money_log'], ['2', 'money_edit']), result('1', 'refused')];
  const pending = { callId: '2', question: 'Change?', card, confirm: 'Change', destructive: false, stale: true };
  const items = thread({ ...empty, messages, pending }, titlesOf);
  expect(items).toHaveLength(2);
  expect(items[1]).toMatchObject({ kind: 'ask', callId: '2', stale: true });
  expect(spoken(items[1])).toBe('Change?, Lunch, S$5.50');
  expect(spoken(items[0])).toBeNull();
});

test('working names what is looked at, once it is known', () => {
  expect(workingText([user], titlesOf)).toBe('Thinking…');
  expect(workingText([user, answer('a', '', ['1', 'money_read'])], titlesOf)).toBe('Looking at your money…');
});
