import { createTurn, MAX_TEXT, type TurnEnv } from '@/core/assistant/turn';
import type { AssistantClient, AssistantRequest, Card, Done, Message, ModuleTool, Prepared, ToolCall } from '@/core/assistant/types';

const card = (title: string): Card => ({ icon: { ion: 'add' }, title, detail: '' });
const question = (title: string) => ({ question: `${title}?`, card: card(title), confirm: 'Yes', destructive: false });
const call = (id: string, name: string, args: unknown = {}): ToolCall => ({ id, name, arguments: args });
const text = (t: string): Answer => ({ ok: true, reply: { text: t, toolCalls: [] } });
const calls = (...toolCalls: ToolCall[]): Answer => ({ ok: true, reply: { text: '', toolCalls } });
const parameters = { type: 'object', properties: {}, required: [], additionalProperties: false } as const;

type Answer = Awaited<ReturnType<AssistantClient>>;

/** A client that gives these answers in turn, over tools that write into `done`. */
function setup(...answers: (Answer | Error | Promise<Answer>)[]) {
  const requests: AssistantRequest[] = [];
  const signals: AbortSignal[] = [];
  const done: string[] = [];
  const undone: string[] = [];
  let undoAnswer: ReturnType<NonNullable<Extract<Done, { ok: true }>['undo']>> = { ok: true };
  const run = (name: string) => (): Done => {
    done.push(name);
    return { ok: true, card: card(`${name} done`), data: { name }, undo: () => (undone.push(name), undoAnswer) };
  };
  const prepared: Record<string, (args: unknown) => Prepared> = {
    read: () => ({ kind: 'read', data: { seen: [...done] } }),
    low: () => ({ kind: 'run', run: run('low'), ...question('low') }),
    high: () => ({ kind: 'ask', run: run('high'), ...question(`high after ${done.length}`) }),
    changed: () => ({ kind: 'ask', run: () => ({ ok: false, message: 'It has changed.' }), ...question('changed') }),
    bad: () => ({ kind: 'refused', message: 'Choose a category.' }),
    throws: () => {
      throw new Error('boom');
    },
    breaks: () => ({
      kind: 'run',
      run: () => {
        throw new Error('boom');
      },
      ...question('breaks'),
    }),
  };
  let tools: ModuleTool[] = Object.entries(prepared).map(([name, prepare]) => ({ name, description: name, parameters, prepare }));
  const client: AssistantClient = async (request, signal) => {
    requests.push(request);
    signals.push(signal);
    // The rule for both sides: each call has exactly one result, and it starts with the person.
    const called = request.messages.flatMap((m) => (m.role === 'assistant' ? m.toolCalls.map((c) => c.id) : []));
    const answered = request.messages.flatMap((m) => (m.role === 'tool' ? [m.callId] : []));
    expect([...answered].sort()).toEqual([...called].sort());
    expect(new Set(called).size).toBe(called.length);
    expect(request.messages[0].role).toBe('user');
    expect(request.messages.length).toBeLessThanOrEqual(40);
    const answer = answers.shift() ?? text('ok');
    if (answer instanceof Error) throw answer;
    return answer;
  };
  const env: TurnEnv = {
    client,
    getTools: () => tools,
    getContext: () => ({ today: '2026-12-30', timeZone: 'UTC', currency: 'SGD', screen: 'money' }),
  };
  const turn = createTurn();
  return {
    turn,
    env,
    requests,
    signals,
    done,
    undone,
    state: turn.getState,
    refuseUndo: () => (undoAnswer = { ok: false, message: 'Too late.' }),
    dropTools: () => (tools = []),
    addTool: (name: string, prepare: (args: unknown) => Prepared) =>
      tools.push({ name, description: name, parameters, prepare }),
  };
}

const results = (messages: Message[]) => messages.flatMap((m) => (m.role === 'tool' ? [[m.callId, m.status]] : []));

function later() {
  let answer!: (a: Answer) => void;
  const promise = new Promise<Answer>((resolve) => (answer = resolve));
  return { promise, answer };
}
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

test('reads, then answers', async () => {
  const { turn, env, requests, state } = setup(calls(call('1', 'read')), text('Nothing yet.'));
  const sent = turn.send('  What is due?  ', env);
  expect(state()).toMatchObject({ status: 'working', messages: [{ role: 'user', text: 'What is due?' }] });
  await sent;
  expect(state()).toMatchObject({ status: 'idle', failure: null });
  expect(state().messages.map((m) => m.role)).toEqual(['user', 'assistant', 'tool', 'assistant']);
  expect(requests).toHaveLength(2);
  expect(requests[0]).toMatchObject({ protocol: 1, today: '2026-12-30', timeZone: 'UTC', currency: 'SGD', screen: 'money' });
  expect(requests[0].tools[0]).toEqual({ name: 'read', description: 'read', parameters });
  expect(requests[1].messages.at(-1)).toMatchObject({ callId: '1', status: 'ok', content: '{"seen":[]}' });
});

test('an empty message is not sent, nor one while it is working', async () => {
  const first = later();
  const { turn, env, requests } = setup(first.promise);
  expect(turn.send('  ', env)).toBeNull();
  const sent = turn.send('a', env);
  expect(turn.send('b', env)).toBeNull();
  first.answer(text('ok'));
  await sent;
  expect(requests).toHaveLength(1);
});

test('a low-risk write runs at once and leaves a card with Undo', async () => {
  const { turn, env, done, state } = setup(calls(call('1', 'low')));
  await turn.send('add', env);
  expect(done).toEqual(['low']);
  expect(state().cards['1'].title).toBe('low done');
  expect(state().undos['1']).toBeDefined();
});

test('a risky write waits, and runs when confirmed, once', async () => {
  const { turn, env, done, requests, state } = setup(calls(call('1', 'high')));
  await turn.send('delete', env);
  expect(state()).toMatchObject({ status: 'asking', pending: { callId: '1', question: 'high after 0?', stale: false } });
  expect(done).toEqual([]);
  expect(requests).toHaveLength(1);
  await Promise.all([turn.confirm('1', env), turn.confirm('1', env)]);
  expect(done).toEqual(['high']);
  expect(state()).toMatchObject({ status: 'idle', pending: null });
  expect(results(requests[1].messages)).toEqual([['1', 'ok']]);
});

test('cancelled, it does not run and the model is told', async () => {
  const { turn, env, done, requests, state } = setup(calls(call('1', 'high')));
  await turn.send('delete', env);
  await turn.cancel('1', env);
  expect(done).toEqual([]);
  expect(results(requests[1].messages)).toEqual([['1', 'declined']]);
  expect(state().cards['1'].title).toBe('high after 0');
});

test('refused at the last moment, the reason is passed on and there is no Undo', async () => {
  const { turn, env, requests, state } = setup(calls(call('1', 'changed')));
  await turn.send('delete', env);
  await turn.confirm('1', env);
  expect(requests[1].messages.at(-1)).toMatchObject({ status: 'refused', content: '{"message":"It has changed."}' });
  expect(state().undos).toEqual({});
});

test.each([
  ['no reply', { ok: true }],
  ['no tool calls', { ok: true, reply: { text: 'Hi' } }],
  ['no text', { ok: true, reply: { toolCalls: [] } }],
  ['a call that is nothing', { ok: true, reply: { text: '', toolCalls: [null] } }],
  ['a call without an id', { ok: true, reply: { text: '', toolCalls: [{ name: 'low' }] } }],
  ['a call without a name', { ok: true, reply: { text: '', toolCalls: [{ id: '1' }] } }],
  ['nothing at all', undefined],
])('a reply with %s is a failure that can be tried again', async (_, answer) => {
  const { turn, env, done, state } = setup(text('Better.'));
  const good = env.client;
  let asked = 0;
  env.client = async (request, signal) => (asked++ === 0 ? (answer as unknown as Answer) : good(request, signal));
  await turn.send('add', env);
  expect(state()).toMatchObject({ status: 'error', failure: 'failed', canRetry: true });
  expect(state().messages).toHaveLength(1);
  expect(done).toEqual([]);
  await turn.retry(env);
  expect(state().status).toBe('idle');
});

/** A write whose card gets a warning only later: the phone's question about notifications. */
function warned(...answers: Answer[]) {
  let warn!: (text: string | null) => void;
  const warning = new Promise<string | null>((resolve) => (warn = resolve));
  const made = setup(calls(call('1', 'warns')), ...answers);
  made.addTool('warns', () => ({
    kind: 'run',
    run: () => ({ ok: true, card: card('warns done'), data: { id: 't' }, undo: () => ({ ok: true }), warning }),
    ...question('warns'),
  }));
  const settled = async (text: string | null) => {
    warn(text);
    await settle();
  };
  return { ...made, warn: settled };
}
const contentOf = (request: AssistantRequest, callId: string) => {
  const result = request.messages.find((m) => m.role === 'tool' && m.callId === callId);
  return result?.role === 'tool' ? JSON.parse(result.content) : undefined;
};

test('a result with a question still open is not sent until it is answered', async () => {
  const { turn, env, warn, state, requests } = warned();
  const sent = turn.send('remind me', env);
  await settle();
  expect(requests).toHaveLength(1);
  expect(state()).toMatchObject({ status: 'working', cards: { '1': card('warns done') }, notes: {} });
  await warn('Notifications are off.');
  await sent;
  expect(contentOf(requests[1], '1')).toEqual({ id: 't', warning: 'Notifications are off.' });
  expect(state()).toMatchObject({ status: 'idle', notes: { '1': 'Notifications are off.' } });
  turn.undo('1');
  expect(state().notes).toEqual({});
});

test('nothing to warn of leaves no note and no warning', async () => {
  const { turn, env, warn, state, requests } = warned();
  const sent = turn.send('remind me', env);
  await warn(null);
  await sent;
  expect(contentOf(requests[1], '1')).toEqual({ id: 't' });
  expect(state().notes).toEqual({});
});

test('stopped while the question is open, nothing is sent; the next message still waits for the answer', async () => {
  const { turn, env, warn, state, requests } = warned();
  const first = turn.send('remind me', env);
  await settle();
  turn.stop();
  expect(state().status).toBe('idle');
  const second = turn.send('thanks', env);
  await settle();
  expect(requests).toHaveLength(1);
  await warn('Notifications are off.');
  await Promise.all([first, second]);
  expect(requests).toHaveLength(2);
  expect(requests[1].messages.at(-1)).toMatchObject({ role: 'user', text: 'thanks' });
  expect(contentOf(requests[1], '1')).toMatchObject({ warning: 'Notifications are off.' });
});

test.each([
  ['undone', (turn: ReturnType<typeof createTurn>) => turn.undo('1')],
  ['cleared', (turn: ReturnType<typeof createTurn>) => turn.reset()],
])('a warning for a card that was %s is dropped', async (_, leave) => {
  const { turn, env, warn, state } = warned();
  const sent = turn.send('remind me', env);
  await settle();
  leave(turn);
  await warn('Notifications are off.');
  await sent;
  expect(state().notes).toEqual({});
  expect(JSON.stringify(state().messages)).not.toContain('Notifications are off.');
});

test('after New chat, nothing waits for an old question', async () => {
  const { turn, env, requests } = warned();
  void turn.send('remind me', env);
  await settle();
  turn.reset();
  await turn.send('hello', env);
  expect(requests.at(-1)?.messages).toMatchObject([{ text: 'hello' }]);
});

test('the second write of a message asks, also when it comes in a later reply', async () => {
  const { turn, env, done, state } = setup(calls(call('1', 'low')), calls(call('2', 'read')), calls(call('3', 'low')));
  await turn.send('add two', env);
  expect(done).toEqual(['low']);
  expect(state()).toMatchObject({ status: 'asking', pending: { callId: '3' } });
});

test('the next message of the person starts the count again', async () => {
  const { turn, env, done } = setup(calls(call('1', 'low')), text('Added.'), calls(call('2', 'low')));
  await turn.send('add', env);
  await turn.send('another', env);
  expect(done).toEqual(['low', 'low']);
});

test('a write that was asked about and cancelled counts; a refused call does not', async () => {
  const cancelled = setup(calls(call('1', 'high')), calls(call('2', 'low')));
  await cancelled.turn.send('x', cancelled.env);
  await cancelled.turn.cancel('1', cancelled.env);
  expect(cancelled.state().pending).toMatchObject({ callId: '2' });

  const refused = setup(calls(call('1', 'bad')), calls(call('2', 'low')));
  await refused.turn.send('x', refused.env);
  expect(refused.done).toEqual(['low']);
});

test('a message longer than the server takes is not sent', () => {
  const { turn, env, state } = setup();
  expect(turn.send('x'.repeat(MAX_TEXT + 1), env)).toBeNull();
  expect(state().messages).toEqual([]);
});

test('a result longer than the server takes is replaced', async () => {
  const { turn, env, requests, addTool } = setup(calls(call('1', 'huge')));
  addTool('huge', () => ({ kind: 'read', data: 'x'.repeat(40_000) }));
  await turn.send('x', env);
  expect(contentOf(requests[1], '1')).toEqual({ message: 'The result is too long to send.' });
});

test('old turns are left out when the conversation is too large to send', async () => {
  const { turn, env, requests, addTool } = setup(...Array.from({ length: 16 }, (_, i) => [calls(call(`${i}`, 'big')), text('ok')]).flat());
  // Three bytes each.
  addTool('big', () => ({ kind: 'read', data: '€'.repeat(13_000) }));
  for (let i = 0; i < 16; i++) await turn.send(`m${i}`, env);
  const last = requests.at(-1)!;
  expect(new TextEncoder().encode(JSON.stringify(last.messages)).length).toBeLessThanOrEqual(450_000);
  expect(last.messages[0]).toMatchObject({ role: 'user' });
  expect(last.messages.length).toBeGreaterThan(20);
});

test('a new message while asking declines what waits', async () => {
  const { turn, env, done, requests } = setup(calls(call('1', 'high'), call('2', 'low')));
  await turn.send('delete', env);
  await turn.send('never mind', env);
  expect(done).toEqual([]);
  expect(results(requests[1].messages)).toEqual([
    ['1', 'declined'],
    ['2', 'declined'],
  ]);
  expect(requests[1].messages.at(-1)).toMatchObject({ role: 'user', text: 'never mind' });
});

test('two writes in one reply both ask, one at a time, and the second sees the first', async () => {
  const { turn, env, done, requests, state } = setup(calls(call('1', 'low'), call('2', 'high'), call('3', 'read')));
  await turn.send('both', env);
  expect(done).toEqual([]);
  expect(state().pending).toMatchObject({ callId: '1', question: 'low?' });
  await turn.confirm('1', env);
  expect(state().pending).toMatchObject({ callId: '2', question: 'high after 1?' });
  // A second tap on the first card must not answer the next one.
  await turn.confirm('1', env);
  expect(done).toEqual(['low']);
  await turn.confirm('2', env);
  expect(done).toEqual(['low', 'high']);
  expect(requests).toHaveLength(2);
  expect(requests[1].messages.at(-1)).toMatchObject({ callId: '3', content: '{"seen":["low","high"]}' });
});

test('a write beside reads still runs at once', async () => {
  const { turn, env, done } = setup(calls(call('1', 'read'), call('2', 'low')));
  await turn.send('add', env);
  expect(done).toEqual(['low']);
});

test('an unknown tool, bad arguments and a tool that throws are refused', async () => {
  const { turn, env, requests, state } = setup(
    calls(call('1', 'nothing'), call('2', 'bad'), call('3', 'throws')),
    calls(call('4', 'breaks')),
  );
  await turn.send('x', env);
  expect(results(requests[2].messages)).toEqual([
    ['1', 'refused'],
    ['2', 'refused'],
    ['3', 'refused'],
    ['4', 'refused'],
  ]);
  expect(requests[1].messages[3]).toMatchObject({ content: '{"message":"Choose a category."}' });
  expect(state().status).toBe('idle');
});

test('a call id runs once, in one reply and in later ones', async () => {
  const { turn, env, done, state } = setup(
    calls(call('1', 'low'), call('1', 'low')),
    { ok: true, reply: { text: 'Added.', toolCalls: [call('1', 'low')] } },
  );
  await turn.send('add', env);
  expect(done).toEqual(['low']);
  expect(state()).toMatchObject({ status: 'idle' });
  expect(state().messages.at(-1)).toMatchObject({ text: 'Added.', toolCalls: [] });
});

test('a reply with nothing in it is a failure', async () => {
  const { turn, env, state } = setup(calls(call('1', 'low')), calls(call('1', 'low')));
  await turn.send('add', env);
  expect(state()).toMatchObject({ status: 'error', failure: 'failed', canRetry: true });
  expect(state().messages.at(-1)).toMatchObject({ role: 'tool' });
});

test('only the first eight calls of a reply count', async () => {
  const { turn, env, requests } = setup(calls(...Array.from({ length: 9 }, (_, i) => call(`${i}`, 'read'))));
  await turn.send('x', env);
  expect(results(requests[1].messages)).toHaveLength(8);
});

test('Try again sends the results it has and writes nothing again', async () => {
  const { turn, env, done, requests, state } = setup(calls(call('1', 'low')), new Error('network'), text('Added.'));
  await turn.send('add', env);
  expect(state()).toMatchObject({ status: 'error', failure: 'failed', canRetry: true });
  await turn.retry(env);
  expect(done).toEqual(['low']);
  expect(requests[2].messages).toEqual(requests[1].messages);
  expect(state()).toMatchObject({ status: 'idle', failure: null });
});

test('the daily limit cannot be tried again, being offline can, however often', async () => {
  const offline = { ok: false, reason: 'offline' } as const;
  const { turn, env, requests, state } = setup(...Array<Answer>(6).fill(offline), { ok: false, reason: 'limit' });
  await turn.send('a', env);
  for (let i = 0; i < 6; i++) {
    expect(state()).toMatchObject({ failure: 'offline', canRetry: true });
    await turn.retry(env);
  }
  expect(state()).toMatchObject({ status: 'error', failure: 'limit', canRetry: false });
  await turn.retry(env);
  expect(requests).toHaveLength(7);
});

test('stops after five requests, and the calls of the fifth do not run', async () => {
  const reads = ['1', '2', '3', '4'].map((id) => calls(call(id, 'read')));
  const { turn, env, done, requests, state } = setup(...reads, calls(call('5', 'low')), text('Hello.'));
  await turn.send('x', env);
  expect(requests).toHaveLength(5);
  expect(done).toEqual([]);
  expect(state()).toMatchObject({ status: 'error', failure: 'failed', canRetry: false });
  await turn.retry(env);
  expect(requests).toHaveLength(5);
  // A new message has five of its own.
  await turn.send('y', env);
  expect(state().status).toBe('idle');
});

test('a request that got no reply is not one of the five', async () => {
  const none = [new Error('network'), { ok: false, reason: 'failed' } as const, calls(), text('')];
  const { turn, env, requests, state } = setup(...none, ...none, text('Here.'));
  await turn.send('x', env);
  for (let i = 0; i < 8; i++) {
    expect(state()).toMatchObject({ status: 'error', canRetry: true });
    // Nothing is sent again until it is asked for.
    expect(requests).toHaveLength(i + 1);
    await turn.retry(env);
  }
  expect(state().status).toBe('idle');
});

test('five replies are the most, whatever failed between them', async () => {
  const reads = ['1', '2', '3', '4', '5'].flatMap((id) => [new Error('network'), calls(call(id, 'read'))]);
  const { turn, env, requests, state } = setup(...reads, text('Hello.'));
  await turn.send('x', env);
  while (state().canRetry) await turn.retry(env);
  expect(requests).toHaveLength(10);
  expect(state()).toMatchObject({ status: 'error', failure: 'failed', canRetry: false });
});

test('stop aborts, and a late answer is dropped', async () => {
  const first = later();
  const { turn, env, done, signals, state } = setup(first.promise);
  const sent = turn.send('add', env);
  turn.stop();
  expect(signals[0].aborted).toBe(true);
  expect(state().status).toBe('idle');
  first.answer(calls(call('1', 'low')));
  await sent;
  expect(done).toEqual([]);
  expect(state().messages).toHaveLength(1);
});

test('a late answer does not disturb the request after it', async () => {
  const first = later();
  const second = later();
  const { turn, env, state } = setup(first.promise, second.promise);
  void turn.send('a', env);
  turn.stop();
  void turn.send('b', env);
  first.answer(text('late'));
  await settle();
  expect(state().status).toBe('working');
  second.answer(text('on time'));
  await settle();
  expect(state().messages.map((m) => ('text' in m ? m.text : ''))).toEqual(['a', 'b', 'on time']);
});

test('stopped while asking, the question stays, cannot be answered until resumed, and the calls after it are declined', async () => {
  const { turn, env, done, requests, state } = setup(calls(call('1', 'high'), call('2', 'low')));
  await turn.send('x', env);
  turn.stop();
  expect(state()).toMatchObject({ status: 'asking', pending: { callId: '1', stale: true } });
  expect(results(state().messages)).toEqual([['2', 'declined']]);
  await turn.confirm('1', env);
  expect(done).toEqual([]);
  done.push('elsewhere');
  await turn.resume(env);
  expect(state().pending).toMatchObject({ question: 'high after 1?', stale: false });
  await turn.confirm('1', env);
  expect(done).toEqual(['elsewhere', 'high']);
  expect(requests).toHaveLength(2);
});

test('a question that no longer holds when resumed is refused and the model is told', async () => {
  const { turn, env, dropTools, requests, state } = setup(calls(call('1', 'high')));
  await turn.send('x', env);
  turn.stop();
  dropTools();
  await turn.resume(env);
  expect(results(requests[1].messages)).toEqual([['1', 'refused']]);
  expect(state()).toMatchObject({ status: 'idle', pending: null });
});

test('resuming with nothing waiting does nothing', async () => {
  const { turn, env, requests, state } = setup(calls(call('1', 'high')));
  await turn.resume(env);
  await turn.send('x', env);
  const before = state();
  await turn.resume(env);
  expect(state()).toBe(before);
  expect(requests).toHaveLength(1);
});

test('undo marks the call undone, once', async () => {
  const { turn, env, undone, requests, state } = setup(calls(call('1', 'low')));
  await turn.send('add', env);
  turn.undo('1');
  turn.undo('1');
  expect(undone).toEqual(['low']);
  expect(state().undos).toEqual({});
  await turn.send('and now?', env);
  expect(results(requests[2].messages)).toEqual([['1', 'undone']]);
});

test('a refused undo keeps the result and says why', async () => {
  const { turn, env, refuseUndo, state } = setup(calls(call('1', 'low')));
  await turn.send('add', env);
  refuseUndo();
  turn.undo('1');
  expect(results(state().messages)).toEqual([['1', 'ok']]);
  expect(state()).toMatchObject({ undos: {}, notes: { 1: 'Too late.' } });
});

test('sends at most 40 messages, from a message of the person, and keeps the rest', async () => {
  const { turn, env, requests, state } = setup();
  for (let i = 0; i < 25; i++) await turn.send(`${i}`, env);
  expect(state().messages).toHaveLength(50);
  // The last 40 would begin with an answer.
  expect(requests.at(-1)!.messages).toHaveLength(39);
  expect(requests.at(-1)!.messages[0]).toMatchObject({ role: 'user', text: '5' });
});

test('New chat clears everything and drops an answer that is under way', async () => {
  const second = later();
  const { turn, env, state } = setup(calls(call('1', 'low')), text('ok'), second.promise);
  await turn.send('a', env);
  const sent = turn.send('b', env);
  turn.reset();
  second.answer(text('late'));
  await sent;
  expect(state()).toMatchObject({ messages: [], cards: {}, undos: {}, notes: {}, pending: null, status: 'idle' });
});

test('listeners hear of changes until they leave', async () => {
  const { turn, env } = setup();
  const heard = jest.fn();
  const leave = turn.subscribe(heard);
  await turn.send('a', env);
  const times = heard.mock.calls.length;
  expect(times).toBeGreaterThan(0);
  leave();
  turn.reset();
  expect(heard).toHaveBeenCalledTimes(times);
});
