// The conversation and the rules for running tools, without React. Everything is kept in memory.
import { newId } from '@/core/offline/ids';
import { refuse } from '@/core/assistant/tool';
import type {
  AssistantClient,
  AssistantFailure,
  AssistantReply,
  AssistantRequest,
  Card,
  Done,
  Message,
  ModuleTool,
  Prepared,
  Question,
  ToolCall,
  ToolStatus,
  Undo,
} from '@/core/assistant/types';

const MAX_REPLIES = 5;
const MAX_MESSAGES = 40;
/** With five replies this keeps one message of the person, and all that follows from it, within 40 messages. */
const MAX_CALLS = 8;
// What the server takes. A request over one of these would be refused, and so would every one after it.
export const MAX_TEXT = 4_000;
const MAX_RESULT_CHARS = 40_000;
/** The server takes 500,000 bytes; the rest is for the tools and what is sent about the day. */
const MAX_MESSAGE_BYTES = 450_000;

export type TurnState = {
  messages: Message[];
  status: 'idle' | 'working' | 'asking' | 'error';
  /** Why there is no answer. Set exactly while the status is `error`. */
  failure: AssistantFailure | null;
  canRetry: boolean;
  /** `stale` from when the screen is left until the question is prepared again. It cannot be answered then. */
  pending: (Question & { callId: string; stale: boolean }) | null;
  // By call id.
  cards: Readonly<Record<string, Card>>;
  undos: Readonly<Record<string, Undo>>;
  /** Why something could not be undone. */
  notes: Readonly<Record<string, string>>;
};

export type TurnEnv = {
  client: AssistantClient;
  /** Both are asked each time they are needed, so that the newest data is used. */
  getTools: () => ModuleTool[];
  getContext: () => Pick<AssistantRequest, 'today' | 'timeZone' | 'currency' | 'screen'>;
};

const EMPTY: TurnState = {
  messages: [],
  status: 'idle',
  failure: null,
  canRetry: false,
  pending: null,
  cards: {},
  undos: {},
  notes: {},
};

const tooLarge = (messages: Message[]) => new TextEncoder().encode(JSON.stringify(messages)).length > MAX_MESSAGE_BYTES;

/** The newest messages, from one of the person, so that no result is sent without its call. */
function latest(messages: Message[]): Message[] {
  const from = Math.max(messages.length - MAX_MESSAGES, 0);
  let start = messages.findIndex((m, i) => i >= from && m.role === 'user');
  while (tooLarge(messages.slice(start))) {
    const next = messages.findIndex((m, i) => i > start && m.role === 'user');
    if (next < 0) break;
    start = next;
  }
  return messages.slice(start);
}

function prepare(call: ToolCall, tools: ModuleTool[]): Prepared {
  const tool = tools.find((t) => t.name === call.name);
  if (!tool) return refuse(`There is no tool called ${call.name}.`);
  try {
    return tool.prepare(call.arguments);
  } catch {
    return refuse('That did not work.');
  }
}

function carryOut(run: () => Done): Done {
  try {
    return run();
  } catch {
    return { ok: false, message: 'That did not work.' };
  }
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** What the backend sent is not trusted to have the shape of its type. */
const readable = (reply: unknown) =>
  isObject(reply) &&
  typeof reply.text === 'string' &&
  Array.isArray(reply.toolCalls) &&
  reply.toolCalls.every((c) => isObject(c) && typeof c.id === 'string' && typeof c.name === 'string');

const omit = <T>(record: Readonly<Record<string, T>>, key: string): Record<string, T> =>
  Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));

export function createTurn() {
  let state = EMPTY;
  const listeners = new Set<() => void>();
  let replies = 0;
  let current: AbortController | null = null;
  let waiting: { call: ToolCall; run: () => Done } | null = null;
  /** The calls of the last reply that come after the one that waits. */
  let queue: ToolCall[] = [];
  let everyWriteAsks = false;
  /** The writes run or asked about since the person's last message. */
  let writes = 0;
  /** Questions of the phone that no result can be sent before. */
  const held = new Set<Promise<void>>();

  const set = (change: Partial<TurnState>) => {
    state = { ...state, ...change };
    listeners.forEach((listener) => listener());
  };

  const addResult = (callId: string, status: ToolStatus, data: unknown) => {
    let content = JSON.stringify(data ?? null);
    if (content.length > MAX_RESULT_CHARS) content = JSON.stringify({ message: 'The result is too long to send.' });
    set({ messages: [...state.messages, { role: 'tool', id: newId(), callId, status, content }] });
  };

  /** A warning that is known only after the action: it goes under the card and into the result. */
  const warn = (callId: string, card: Card, warning: string) => {
    const undone = state.messages.some((m) => m.role === 'tool' && m.callId === callId && m.status === 'undone');
    // Not after New chat or Undo.
    if (state.cards[callId] !== card || undone) return;
    set({
      // Never over why it could not be undone.
      notes: state.notes[callId] ? state.notes : { ...state.notes, [callId]: warning },
      messages: state.messages.map((m) =>
        m.role === 'tool' && m.callId === callId
          ? { ...m, content: JSON.stringify({ ...JSON.parse(m.content), warning }) }
          : m,
      ),
    });
  };

  const declineQueue = () => {
    queue.forEach((call) => addResult(call.id, 'declined', { message: 'Not done.' }));
    queue = [];
  };

  const declineWaiting = () => {
    if (!waiting || !state.pending) return;
    set({ cards: { ...state.cards, [waiting.call.id]: state.pending.card }, pending: null });
    addResult(waiting.call.id, 'declined', { message: 'The person did not want this.' });
    waiting = null;
  };

  const finish = (callId: string, done: Done) => {
    if (!done.ok) return addResult(callId, 'refused', { message: done.message });
    set({
      cards: { ...state.cards, [callId]: done.card },
      undos: done.undo ? { ...state.undos, [callId]: done.undo } : state.undos,
    });
    addResult(callId, 'ok', done.data);
    if (!done.warning) return;
    const answered: Promise<void> = done.warning
      .then((warning) => {
        if (warning) warn(callId, done.card, warning);
      })
      .catch(() => undefined)
      .finally(() => held.delete(answered));
    held.add(answered);
  };

  const fail = (failure: AssistantFailure) =>
    set({ status: 'error', failure, canRetry: failure !== 'limit' && replies < MAX_REPLIES });

  /** Runs the call or asks about it. Prepared here and not earlier, so that it sees what the calls before it did. */
  const handle = (call: ToolCall, env: TurnEnv) => {
    const prepared = prepare(call, env.getTools());
    if (prepared.kind === 'refused') return addResult(call.id, 'refused', { message: prepared.message });
    if (prepared.kind === 'read') return addResult(call.id, 'ok', prepared.data);
    writes++;
    if (prepared.kind === 'run' && !everyWriteAsks) return finish(call.id, carryOut(prepared.run));
    const { question, card, confirm, destructive, run } = prepared;
    waiting = { call, run };
    set({ status: 'asking', pending: { callId: call.id, question, card, confirm, destructive, stale: false } });
  };

  /** Goes through the calls that are left, and asks for the next reply when none of them waits. */
  const advance = async (env: TurnEnv): Promise<void> => {
    while (!waiting && queue.length > 0) handle(queue.shift()!, env);
    if (!waiting) await request(env);
  };

  const receive = async (reply: AssistantReply, env: TurnEnv): Promise<void> => {
    const seen = new Set(state.messages.flatMap((m) => (m.role === 'assistant' ? m.toolCalls.map((c) => c.id) : [])));
    const toolCalls = reply.toolCalls.filter((c) => !seen.has(c.id) && seen.add(c.id)).slice(0, MAX_CALLS);
    if (reply.text.trim() === '' && toolCalls.length === 0) return fail('failed');
    // Only a reply counts towards the five. A failed request is sent again only when the person asks, and the
    // server's daily limit counts every one.
    replies++;
    set({ messages: [...state.messages, { role: 'assistant', id: newId(), text: reply.text, toolCalls }] });
    if (toolCalls.length === 0) return set({ status: 'idle' });
    if (replies >= MAX_REPLIES) {
      toolCalls.forEach((c) => addResult(c.id, 'refused', { message: 'Too many steps for one message. This was not done.' }));
      return fail('failed');
    }
    const tools = env.getTools();
    // A refused call counts as a write: it may be one that fits once the call before it has run.
    everyWriteAsks = writes + toolCalls.filter((c) => prepare(c, tools).kind !== 'read').length > 1;
    queue = [...toolCalls];
    await advance(env);
  };

  const request = async (env: TurnEnv): Promise<void> => {
    const controller = new AbortController();
    current = controller;
    set({ status: 'working', failure: null, canRetry: false });
    let answer: Awaited<ReturnType<AssistantClient>>;
    try {
      if (held.size > 0) {
        await Promise.all(held);
        // Stopped or cleared while the phone asked.
        if (controller.signal.aborted) return;
      }
      const tools = env.getTools().map(({ name, description, parameters }) => ({ name, description, parameters }));
      const messages = latest(state.messages);
      answer = await env.client({ protocol: 1, messages, tools, ...env.getContext() }, controller.signal);
      if (!isObject(answer) || (answer.ok && !readable(answer.reply))) answer = { ok: false, reason: 'failed' };
    } catch {
      answer = { ok: false, reason: 'failed' };
    }
    // Stopped or cleared meanwhile, whether or not the client gave up.
    if (controller.signal.aborted) return;
    current = null;
    if (answer.ok) return receive(answer.reply, env);
    fail(answer.reason);
  };

  const abort = () => {
    current?.abort();
    current = null;
  };

  return {
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    /** Null when it is not taken: it is empty, or an answer is under way. */
    send: (text: string, env: TurnEnv): Promise<void> | null => {
      const message = text.trim();
      if (message === '' || message.length > MAX_TEXT || state.status === 'working') return null;
      declineWaiting();
      declineQueue();
      replies = 0;
      writes = 0;
      set({ messages: [...state.messages, { role: 'user', id: newId(), text: message }] });
      return request(env);
    },

    /** Both name the call, so that a second tap cannot answer the next question. */
    confirm: async (callId: string, env: TurnEnv): Promise<void> => {
      if (!waiting || !state.pending || state.pending.callId !== callId || state.pending.stale) return;
      const { run } = waiting;
      waiting = null;
      set({ cards: { ...state.cards, [callId]: state.pending.card }, pending: null });
      finish(callId, carryOut(run));
      await advance(env);
    },
    cancel: async (callId: string, env: TurnEnv): Promise<void> => {
      if (state.pending?.callId !== callId || state.pending.stale) return;
      declineWaiting();
      await advance(env);
    },

    retry: async (env: TurnEnv): Promise<void> => {
      if (state.status === 'error' && state.canRetry) await request(env);
    },

    /** Also when the screen is left. A question stays, to be prepared again by `resume`. */
    stop: (): void => {
      abort();
      declineQueue();
      if (state.pending) set({ pending: { ...state.pending, stale: true } });
      else if (state.status === 'working') set({ status: 'idle' });
    },
    resume: async (env: TurnEnv): Promise<void> => {
      if (!waiting || !state.pending?.stale) return;
      const { call } = waiting;
      waiting = null;
      set({ pending: null });
      everyWriteAsks = true;
      queue = [call];
      await advance(env);
    },

    undo: (callId: string): void => {
      const undo = state.undos[callId];
      if (!undo) return;
      const undone = undo();
      const undos = omit(state.undos, callId);
      if (!undone.ok) return set({ undos, notes: { ...state.notes, [callId]: undone.message } });
      set({
        undos,
        notes: omit(state.notes, callId),
        messages: state.messages.map((m) => (m.role === 'tool' && m.callId === callId ? { ...m, status: 'undone' } : m)),
      });
    },

    reset: (): void => {
      abort();
      waiting = null;
      queue = [];
      replies = 0;
      writes = 0;
      held.clear();
      set(EMPTY);
    },
  };
}

export type Turn = ReturnType<typeof createTurn>;
