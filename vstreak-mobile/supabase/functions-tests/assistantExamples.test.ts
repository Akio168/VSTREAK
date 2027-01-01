// Keeps the hand-run example requests true to the app and to the server. Nothing here calls a model.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import cases from '../evals/assistant/cases.json';
import { READS, requestOf, score, type Example } from '../evals/assistant/score';
import { readRequest } from '../functions/assistant/request';
import { argumentProblem } from '@/core/assistant/tool';
import type { ModuleTool } from '@/core/assistant/types';
import { moneyTools, type MoneySource } from '@/modules/money/tools';
import { taskTools, type TaskSourceData } from '@/modules/tasks/tools';

// A tool's source is only asked when a call is prepared.
const real: ModuleTool[] = [...moneyTools({} as MoneySource), ...taskTools({} as TaskSourceData)];
const specs = real.map(({ name, description, parameters }) => ({ name, description, parameters }));
const file = path.join(__dirname, '../evals/assistant/tools.json');
// After a change to the app's tools: UPDATE_TOOLS=1 npx jest supabase/functions-tests/assistantExamples
if (process.env.UPDATE_TOOLS) writeFileSync(file, `${JSON.stringify(specs, null, 2)}\n`);
const tools = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
const examples = cases.examples as Example[];

test('the copy of the tools is the app’s', () => {
  expect(tools).toEqual(JSON.parse(JSON.stringify(specs)));
});

test('the reads are tools', () => {
  expect(specs.map((s) => s.name)).toEqual(expect.arrayContaining([...READS]));
});

test('the names are not used twice', () => {
  expect(new Set(examples.map((e) => e.name)).size).toBe(examples.length);
});

test.each(examples)('$name: the server accepts the request', (example) => {
  expect(readRequest(JSON.stringify(requestOf(example, cases.context, tools)))).not.toBeNull();
});

test.each(examples)('$name: what is expected can be met', ({ expect: wanted }) => {
  for (const call of wanted.calls ?? []) {
    for (const name of [call.tool].flat()) {
      const tool = real.find((t) => t.name === name)!;
      expect(tool).toBeDefined();
      expect(argumentProblem({ ...tool.parameters, required: [] }, call.args ?? {})).toBeNull();
    }
  }
});

describe('score', () => {
  const add = { name: 'add_task', arguments: { title: 'Call Mum', date: '2027-01-03' } };
  const look = { name: 'list_tasks', arguments: {} };
  const wanted = { calls: [{ tool: 'add_task', args: { title: 'call mum' } }] };

  test('passes the expected call, whatever is read besides it', () => {
    expect(score(wanted, { text: '', toolCalls: [look, add] })).toEqual([]);
  });

  test('takes any of several tools, and amounts by value', () => {
    const entry = { name: 'log_entry', arguments: { amount: '5.5' } };
    expect(score({ calls: [{ tool: ['log_entry'], args: { amount: '5.50' } }] }, { text: '', toolCalls: [entry] })).toEqual([]);
    expect(score({ calls: [{ tool: ['get_agenda', 'list_tasks'] }] }, { text: '', toolCalls: [look] })).toEqual([]);
  });

  test('reads a curly apostrophe as a plain one', () => {
    expect(score({ says: "can't" }, { text: 'I can’t.', toolCalls: [] })).toEqual([]);
  });

  test.each([
    ['a missing call', wanted, { text: 'Added.', toolCalls: [] }],
    ['a wrong argument', wanted, { text: '', toolCalls: [{ ...add, arguments: { title: 'Call Dad' } }] }],
    ['a write too many', wanted, { text: '', toolCalls: [add, add] }],
    ['a write where none is wanted', {}, { text: '', toolCalls: [add] }],
    ['no question', { asks: true }, { text: 'Done.', toolCalls: [] }],
    ['a word that is not said', { says: 'doctor' }, { text: 'Rest it.', toolCalls: [] }],
  ] as const)('fails %s', (_name, expected, reply) => {
    expect(score(expected, { ...reply, toolCalls: [...reply.toolCalls] })).not.toEqual([]);
  });
});
