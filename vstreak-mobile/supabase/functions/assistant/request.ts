// `protocol: 1`, as src/core/assistant/types.ts in the app has it. The functions cannot import from the app.

export const MAX_MESSAGES = 40;
export const MAX_CALLS = 8;
export const MAX_TOOLS = 32;
export const MAX_TOOLS_CHARS = 30_000;
export const MAX_USER_CHARS = 4_000;
/** Also what a reply is cut to, so that it can be sent back. */
export const MAX_REPLY_CHARS = 8_000;
export const MAX_ARGUMENT_CHARS = 4_000;
/** A read returns at most 50 rows, which is under half of this. */
export const MAX_RESULT_CHARS = 40_000;
/** Room for a long conversation with several full reads. The app limits messages, not their size. */
export const MAX_BODY_BYTES = 500_000;
export const MAX_NAME_CHARS = 64;
export const CALL_NAME = new RegExp(`^[A-Za-z0-9_-]{1,${MAX_NAME_CHARS}}$`);
const MAX_ID_CHARS = 100;
const MAX_DESCRIPTION_CHARS = 1_000;

const STATUSES = ['ok', 'refused', 'declined', 'undone'] as const;
const VALUE_TYPES = ['string', 'integer', 'boolean', 'array'] as const;
type ValueType = (typeof VALUE_TYPES)[number];

export type ToolCall = { id: string; name: string; arguments: unknown };
export type Message =
  | { role: 'user'; id: string; text: string }
  | { role: 'assistant'; id: string; text: string; toolCalls: ToolCall[] }
  | { role: 'tool'; id: string; callId: string; status: (typeof STATUSES)[number]; content: string };
export type Property = {
  type: ValueType | [ValueType, 'null'];
  description?: string;
  enum?: string[];
  format?: 'date' | 'time';
  minimum?: number;
  maximum?: number;
  items?: { type: 'string'; enum: string[] };
};
export type Tool = {
  name: string;
  description: string;
  parameters: { type: 'object'; properties: Record<string, Property>; required: string[]; additionalProperties: false };
};
export type AssistantRequest = {
  protocol: 1;
  messages: Message[];
  tools: Tool[];
  today: string;
  timeZone: string;
  currency: string | null;
  screen: string | null;
};

type Fields = Record<string, unknown>;
const isObject = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max;
const isName = (value: unknown): value is string => typeof value === 'string' && CALL_NAME.test(value);
const isId = (value: unknown): value is string => isText(value, MAX_ID_CHARS) && value !== '';
const isTexts = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length <= 100 && value.every((v) => isText(v, 100));

function isJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

function readCall(value: unknown): ToolCall | null {
  if (!isObject(value) || !isName(value.id) || !isName(value.name)) return null;
  const args = value.arguments ?? null;
  return JSON.stringify(args).length <= MAX_ARGUMENT_CHARS ? { id: value.id, name: value.name, arguments: args } : null;
}

/**
 * The conversation must be one a model accepts: it starts with the person, every call has exactly one result before the
 * next message, in any order, and it ends with something to answer.
 */
function readMessages(value: unknown): Message[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_MESSAGES) return null;
  const messages: Message[] = [];
  const used = new Set<string>();
  const open = new Set<string>();
  for (const raw of value) {
    if (!isObject(raw) || !isId(raw.id)) return null;
    const { role, id } = raw;
    if (messages.length === 0 && role !== 'user') return null;
    if (role === 'tool') {
      const { callId, content } = raw;
      const status = STATUSES.find((s) => s === raw.status);
      if (typeof callId !== 'string' || !open.delete(callId) || !status) return null;
      if (!isText(content, MAX_RESULT_CHARS) || !isJson(content)) return null;
      messages.push({ role, id, callId, status, content });
    } else if (open.size > 0) {
      return null;
    } else if (role === 'user') {
      if (!isText(raw.text, MAX_USER_CHARS) || raw.text.trim() === '') return null;
      messages.push({ role, id, text: raw.text });
    } else if (role === 'assistant') {
      const { text, toolCalls } = raw;
      if (!isText(text, MAX_REPLY_CHARS) || !Array.isArray(toolCalls) || toolCalls.length > MAX_CALLS) return null;
      if (toolCalls.length === 0 && text.trim() === '') return null;
      const calls: ToolCall[] = [];
      for (const item of toolCalls) {
        const call = readCall(item);
        if (!call || used.has(call.id)) return null;
        used.add(call.id);
        open.add(call.id);
        calls.push(call);
      }
      messages.push({ role, id, text, toolCalls: calls });
    } else {
      return null;
    }
  }
  return open.size === 0 && messages[messages.length - 1].role !== 'assistant' ? messages : null;
}

const valueType = (value: unknown) => VALUE_TYPES.find((type) => type === value);

function readProperty(value: unknown): Property | null {
  if (!isObject(value)) return null;
  const { type, description, enum: allowed, format, minimum, maximum, items } = value;
  const nullable = Array.isArray(type) && type.length === 2 && type[1] === 'null';
  const base = valueType(nullable ? type[0] : type);
  if (!base) return null;
  const property: Property = { type: nullable ? [base, 'null'] : base };
  if (description !== undefined) {
    if (!isText(description, MAX_DESCRIPTION_CHARS)) return null;
    property.description = description;
  }
  if (allowed !== undefined) {
    if (!isTexts(allowed)) return null;
    property.enum = allowed;
  }
  if (format !== undefined) {
    if (format !== 'date' && format !== 'time') return null;
    property.format = format;
  }
  for (const [key, bound] of [['minimum', minimum], ['maximum', maximum]] as const) {
    if (bound === undefined) continue;
    if (typeof bound !== 'number' || !Number.isFinite(bound)) return null;
    property[key] = bound;
  }
  if (items !== undefined) {
    if (!isObject(items) || items.type !== 'string' || !isTexts(items.enum)) return null;
    property.items = { type: 'string', enum: items.enum };
  }
  return property;
}

// A letter first, so that no name reaches an object's own machinery.
const PROPERTY_NAME = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;

function readTool(value: unknown): Tool | null {
  if (!isObject(value) || !isName(value.name) || !isText(value.description, MAX_DESCRIPTION_CHARS)) return null;
  const { parameters } = value;
  if (!isObject(parameters) || parameters.type !== 'object' || parameters.additionalProperties !== false) return null;
  const { properties, required } = parameters;
  if (!isObject(properties) || !isTexts(required)) return null;
  const read: Record<string, Property> = {};
  for (const [name, raw] of Object.entries(properties)) {
    const property = PROPERTY_NAME.test(name) ? readProperty(raw) : null;
    if (!property) return null;
    read[name] = property;
  }
  if (!required.every((name) => Object.hasOwn(read, name))) return null;
  return {
    name: value.name,
    description: value.description,
    parameters: { type: 'object', properties: read, required, additionalProperties: false },
  };
}

function readTools(value: unknown): Tool[] | null {
  if (!Array.isArray(value) || value.length > MAX_TOOLS) return null;
  const tools: Tool[] = [];
  for (const raw of value) {
    const tool = readTool(raw);
    if (!tool || tools.some((t) => t.name === tool.name)) return null;
    tools.push(tool);
  }
  return JSON.stringify(tools).length <= MAX_TOOLS_CHARS ? tools : null;
}

// These go into the system prompt, so nothing but their own shape is let through.
const TIME_ZONE = /^[A-Za-z0-9_+/-]{1,64}$/;
const CURRENCY = /^[A-Z]{3}$/;
const SCREEN = /^[a-z0-9_-]{1,32}$/;

function isDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  // 30 February would come back as a day of March.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

const matches = (value: unknown, pattern: RegExp): value is string => typeof value === 'string' && pattern.test(value);

function read(body: unknown): AssistantRequest | null {
  if (!isObject(body) || body.protocol !== 1) return null;
  const { today, timeZone, currency, screen } = body;
  if (!isDay(today) || !matches(timeZone, TIME_ZONE)) return null;
  if (currency !== null && !matches(currency, CURRENCY)) return null;
  if (screen !== null && !matches(screen, SCREEN)) return null;
  const messages = readMessages(body.messages);
  const tools = readTools(body.tools);
  return messages && tools ? { protocol: 1, messages, tools, today, timeZone, currency, screen } : null;
}

/** The request with only its known fields, or null when anything is wrong with it. */
export function readRequest(rawBody: string): AssistantRequest | null {
  if (rawBody.length > MAX_BODY_BYTES) return null;
  try {
    return read(JSON.parse(rawBody));
  } catch {
    // Not JSON, or nested too deeply to be written out again.
    return null;
  }
}
