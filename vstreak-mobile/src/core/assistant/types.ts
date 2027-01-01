import type { ComponentType, ReactNode } from 'react';
import type { ModuleAction } from '@/core/modules/registry';
import type { IconSpec } from '@/ui/Icon';

// What the app and the backend send each other.

type JsonType = 'string' | 'integer' | 'boolean' | 'array';
export type JsonProperty = {
  /** With 'null', the value may also be null. */
  type: JsonType | readonly [JsonType, 'null'];
  description?: string;
  enum?: readonly string[];
  /** `date` is YYYY-MM-DD and `time` is HH:MM, 24 hours. */
  format?: 'date' | 'time';
  minimum?: number;
  maximum?: number;
  items?: { type: 'string'; enum: readonly string[] };
};
/** A closed object: a property that is not named is refused. */
export type JsonSchema = {
  type: 'object';
  properties: Readonly<Record<string, JsonProperty>>;
  required: readonly string[];
  additionalProperties: false;
};

export type ToolSpec = { name: string; description: string; parameters: JsonSchema };
export type ToolCall = { id: string; name: string; arguments: unknown };
export type ToolStatus = 'ok' | 'refused' | 'declined' | 'undone';

export type Message =
  | { role: 'user'; id: string; text: string }
  | { role: 'assistant'; id: string; text: string; toolCalls: ToolCall[] }
  /** `content` is JSON. */
  | { role: 'tool'; id: string; callId: string; status: ToolStatus; content: string };

export type AssistantRequest = {
  protocol: 1;
  messages: Message[];
  tools: ToolSpec[];
  /** YYYY-MM-DD in the profile's time zone. */
  today: string;
  timeZone: string;
  currency: string | null;
  /** The id of the module it was opened from. */
  screen: string | null;
};
export type AssistantReply = { text: string; toolCalls: ToolCall[] };
export type AssistantFailure = 'offline' | 'limit' | 'failed';
export type AssistantClient = (
  request: AssistantRequest,
  signal: AbortSignal,
) => Promise<{ ok: true; reply: AssistantReply } | { ok: false; reason: AssistantFailure }>;

// What a module provides.

export type Card = { icon: IconSpec; title: string; detail: string };
export type Undo = () => { ok: true } | { ok: false; message: string };
export type Done =
  /** `warning` is said under the card once it is known; null is nothing to say. */
  | { ok: true; card: Card; data: unknown; undo: Undo | null; warning?: Promise<string | null> }
  | { ok: false; message: string };
/** `card` is the thing as it is stored, with what would change. */
export type Question = { question: string; card: Card; confirm: string; destructive: boolean };
export type Prepared =
  | { kind: 'read'; data: unknown }
  /** Runs at once. Its question is for a reply that holds several writes. */
  | ({ kind: 'run'; run: () => Done } & Question)
  | ({ kind: 'ask'; run: () => Done } & Question)
  | { kind: 'refused'; message: string };

export type ModuleTool = ToolSpec & { prepare: (args: unknown) => Prepared };
export type ModuleTools = { ready: boolean; failed: boolean; retry: () => void; tools: ModuleTool[] };

export type ModuleAssistant = {
  suggestions: readonly string[];
  /** Offered while the assistant is not connected. */
  start: ModuleAction;
  /** Loads the module's data and hands its tools down. */
  Tools: ComponentType<{ children: (module: ModuleTools) => ReactNode }>;
};
