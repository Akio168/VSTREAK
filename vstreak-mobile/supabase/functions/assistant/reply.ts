import type { ModelToolCall } from '../_shared/modelClient.ts';
import { MAX_ARGUMENT_CHARS, MAX_CALLS, MAX_NAME_CHARS, MAX_REPLY_CHARS, type ToolCall } from './request.ts';

export type AssistantReply = { text: string; toolCalls: ToolCall[] };

// Control characters other than line breaks and tabs, and those that can reorder what is shown.
const UNWANTED = /(?![\n\t])[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu;

// Cut by length, as the request check counts, without leaving half of a pair.
const cleanText = (text: string) =>
  text.replace(UNWANTED, '').trim().slice(0, MAX_REPLY_CHARS).replace(/[\uD800-\uDBFF]$/, '');

/** Null when it cannot be used. The app refuses a call with such arguments, and the model hears of it. */
function readArguments(text: string): unknown {
  if (text.trim() === '') return {};
  if (text.length > MAX_ARGUMENT_CHARS) return null;
  try {
    const value: unknown = JSON.parse(text);
    // Written out again it can be longer than it was.
    return JSON.stringify(value).length <= MAX_ARGUMENT_CHARS ? value : null;
  } catch {
    return null;
  }
}

/**
 * What the app gets, built so that it passes the request check when it is sent back. Null when nothing is left of it.
 * The ids are our own, because a provider may use one twice.
 */
export function buildReply(text: string, calls: ModelToolCall[], newId: () => string): AssistantReply | null {
  const toolCalls = calls.slice(0, MAX_CALLS).map((call) => ({
    id: newId(),
    name: call.name.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, MAX_NAME_CHARS) || 'unknown',
    arguments: readArguments(call.arguments),
  }));
  const clean = cleanText(text);
  return clean === '' && toolCalls.length === 0 ? null : { text: clean, toolCalls };
}
