// What the conversation shows, worked out from its messages.
import type { Card, Message, Question } from '@/core/assistant/types';
import type { TurnState } from '@/core/assistant/turn';

export type Item =
  | { kind: 'person'; key: string; text: string }
  | { kind: 'answer'; key: string; text: string; used: string | null }
  | { kind: 'ask'; key: string; callId: string; question: Question; stale: boolean }
  | { kind: 'result'; key: string; callId: string; card: Card; undo: boolean; outcome: string | null; note: string | null };

/** The module titles behind the tools of these names, once each. */
export type TitlesOf = (toolNames: string[]) => string[];

type Result = Extract<Message, { role: 'tool' }>;

export const listed = (words: string[]) =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;

function reason(content: string): string | null {
  const data: unknown = JSON.parse(content);
  return typeof data === 'object' && data !== null && 'message' in data ? String(data.message) : null;
}

export function thread(state: TurnState, titlesOf: TitlesOf): Item[] {
  const { messages, pending, cards, undos, notes } = state;
  const results = new Map(messages.flatMap((m) => (m.role === 'tool' ? [[m.callId, m] as const] : [])));
  const items: Item[] = [];
  /** Names of the tools that read something no answer has spoken of yet. */
  let read: string[] = [];

  for (const message of messages) {
    if (message.role === 'tool') continue;
    if (message.role === 'user') {
      read = [];
      items.push({ kind: 'person', key: message.id, text: message.text });
      continue;
    }
    if (message.text.trim() !== '') {
      // No titles while the tools are not loaded.
      const titles = titlesOf(read);
      const used = titles.length ? `Looked at ${listed(titles)}` : null;
      read = [];
      items.push({ kind: 'answer', key: message.id, text: message.text, used });
    }
    for (const call of message.toolCalls) {
      const key = `${message.id}:${call.id}`;
      if (pending?.callId === call.id) {
        items.push({ kind: 'ask', key, callId: call.id, question: pending, stale: pending.stale });
        continue;
      }
      const result: Result | undefined = results.get(call.id);
      if (!result) continue;
      const card = cards[call.id];
      if (!card) {
        // A call without a card read something, or was never carried out: the answer says which.
        if (result.status === 'ok') read.push(call.name);
        continue;
      }
      const outcome = { ok: null, undone: 'Undone', declined: 'Cancelled', refused: 'Not done' }[result.status];
      const note = result.status === 'refused' ? reason(result.content) : (notes[call.id] ?? null);
      items.push({ kind: 'result', key, callId: call.id, card, undo: !!undos[call.id], outcome, note });
    }
  }
  return items;
}

/** What is being looked at: the modules behind the calls of this message of the person. */
export function workingText(messages: Message[], titlesOf: TitlesOf): string {
  const since = messages.slice(messages.findLastIndex((m) => m.role === 'user') + 1);
  const names = since.flatMap((m) => (m.role === 'assistant' ? m.toolCalls.map((c) => c.name) : []));
  const titles = titlesOf(names);
  return titles.length ? `Looking at your ${listed(titles).toLowerCase()}…` : 'Thinking…';
}

/** For a screen reader: what an item says when it appears or changes. The person's own words are not repeated. */
export function spoken(item: Item): string | null {
  if (item.kind === 'person') return null;
  if (item.kind === 'answer') return item.text;
  const card = item.kind === 'ask' ? item.question.card : item.card;
  const parts =
    item.kind === 'ask' ? [item.question.question, card.title, card.detail] : [card.title, card.detail, item.outcome, item.note];
  return parts.filter(Boolean).join(', ');
}
