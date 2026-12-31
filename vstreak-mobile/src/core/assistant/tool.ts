import { addDays } from '@/core/dates';
import type { JsonProperty, JsonSchema, ModuleTool, Prepared } from '@/core/assistant/types';

/** The most rows a read returns. */
export const MAX_ROWS = 50;

export const refuse = (message: string) => ({ kind: 'refused', message }) as const;

// Adding no days turns 30 February into a day of March.
const isDate = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) && addDays(text, 0) === text;
const isTime = (text: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(text);

function problemOf(value: unknown, property: JsonProperty): string | null {
  const nullable = typeof property.type !== 'string';
  const type = typeof property.type === 'string' ? property.type : property.type[0];
  if (value === null && nullable) return null;
  if (type === 'boolean') return typeof value === 'boolean' ? null : 'must be true or false';
  if (type === 'integer') {
    const { minimum = -Infinity, maximum = Infinity } = property;
    if (!Number.isInteger(value)) return 'must be a whole number';
    return (value as number) >= minimum && (value as number) <= maximum ? null : `must be from ${minimum} to ${maximum}`;
  }
  if (type === 'array') {
    const allowed = property.items?.enum ?? [];
    return Array.isArray(value) && value.every((v) => allowed.includes(v)) ? null : `must be a list of: ${allowed.join(', ')}`;
  }
  if (typeof value !== 'string') return 'must be text';
  if (property.enum && !property.enum.includes(value)) return `must be one of: ${property.enum.join(', ')}`;
  if (property.format === 'date' && !isDate(value)) return 'must be a date as YYYY-MM-DD';
  if (property.format === 'time' && !isTime(value)) return 'must be a time as HH:MM';
  return null;
}

/** What is wrong with the arguments of a call, null when they fit. */
export function argumentProblem(schema: JsonSchema, args: unknown): string | null {
  if (typeof args !== 'object' || args === null || Array.isArray(args)) return 'The arguments must be an object.';
  const given = new Map(Object.entries(args));
  const known = new Map(Object.entries(schema.properties));
  for (const name of schema.required) if (!given.has(name)) return `"${name}" is missing.`;
  for (const [name, value] of given) {
    const property = known.get(name);
    if (!property) return `"${name}" is not an argument of this tool.`;
    const problem = problemOf(value, property);
    if (problem) return `"${name}" ${problem}.`;
  }
  return null;
}

/** A tool whose `prepare` only sees arguments that fit its own schema. `A` must describe that schema. */
export function defineTool<A>(
  name: string,
  description: string,
  properties: JsonSchema['properties'],
  required: readonly (keyof A & string)[],
  prepare: (args: A) => Prepared,
): ModuleTool {
  const parameters: JsonSchema = { type: 'object', properties, required, additionalProperties: false };
  return {
    name,
    description,
    parameters,
    prepare: (args) => {
      const problem = argumentProblem(parameters, args);
      return problem ? refuse(problem) : prepare(args as A);
    },
  };
}
