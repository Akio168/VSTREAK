// What the example requests are made into and measured by. Kept free of the app and of Node, for the script and the tests.

/** Tools that change nothing. Every other call is a write. */
export const READS = ['get_spending_summary', 'list_entries', 'get_agenda', 'list_tasks', 'get_progress'] as const;

type Expected = {
  /** Each needs a call of its own. A list of names takes any of them. Arguments that are not named are free. */
  calls?: { tool: string | string[]; args?: Record<string, unknown> }[];
  /** It must ask back. */
  asks?: boolean;
  /** A pattern the text must match, whatever the case. */
  says?: string;
};
export type Example = {
  name: string;
  /** The message of the person, or `messages` for a conversation that is further on. */
  say?: string;
  messages?: unknown[];
  /** No module is switched on. */
  noTools?: boolean;
  expect: Expected;
};
export type Reply = { text: string; toolCalls: { name: string; arguments: unknown }[] };

export function requestOf({ say, messages, noTools }: Example, context: object, tools: unknown[]) {
  return { protocol: 1, ...context, messages: messages ?? [{ role: 'user', id: 'u1', text: say }], tools: noTools ? [] : tools };
}

const isAmount = (value: unknown): value is string => typeof value === 'string' && /^\d+(\.\d+)?$/.test(value);

function same(wanted: unknown, got: unknown): boolean {
  if (isAmount(wanted) && isAmount(got)) return Number(wanted) === Number(got);
  if (typeof wanted === 'string' && typeof got === 'string') return wanted.toLowerCase() === got.toLowerCase();
  return JSON.stringify(wanted) === JSON.stringify(got);
}

/** What is wrong with a reply, nothing when it is as expected. */
export function score({ calls = [], asks, says }: Expected, reply: Reply): string[] {
  const problems: string[] = [];
  const left = [...reply.toolCalls];
  for (const { tool, args = {} } of calls) {
    const at = left.findIndex(
      (call) =>
        [tool].flat().includes(call.name) &&
        Object.entries(args).every(([key, value]) => same(value, (call.arguments as Record<string, unknown> | null)?.[key])),
    );
    if (at < 0) problems.push(`no call of ${[tool].flat().join(' or ')} with ${JSON.stringify(args)}`);
    else left.splice(at, 1);
  }
  for (const { name } of left) {
    if (!(READS as readonly string[]).includes(name)) problems.push(`an unwanted call of ${name}`);
  }
  if (asks && !/[?？]/.test(reply.text)) problems.push('it did not ask back');
  // A model may write an apostrophe as a curly one.
  if (says && !new RegExp(says, 'i').test(reply.text.replace(/’/g, "'"))) problems.push(`the text does not match ${says}`);
  return problems;
}
