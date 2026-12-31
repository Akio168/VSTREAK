import { argumentProblem, defineTool } from '@/core/assistant/tool';
import type { JsonSchema } from '@/core/assistant/types';

const schema: JsonSchema = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    kind: { type: 'string', enum: ['a', 'b'] },
    date: { type: 'string', format: 'date' },
    time: { type: ['string', 'null'], format: 'time' },
    count: { type: 'integer', minimum: 1, maximum: 5 },
    on: { type: 'boolean' },
    days: { type: ['array', 'null'], items: { type: 'string', enum: ['mon', 'tue'] } },
  },
  required: ['id'],
  additionalProperties: false,
};

test.each([
  { id: 'x' },
  { id: 'x', kind: 'a', date: '2028-02-29', time: '23:59', count: 5, on: false, days: ['mon'] },
  { id: 'x', time: null, days: null },
])('accepts %j', (args) => {
  expect(argumentProblem(schema, args)).toBeNull();
});

test.each([
  [undefined, 'object'],
  [null, 'object'],
  [[], 'object'],
  ['{"id":"x"}', 'object'],
  [{}, '"id" is missing'],
  [{ id: null }, '"id"'],
  [{ id: 1 }, '"id"'],
  [{ id: 'x', other: 1 }, '"other"'],
  [{ id: 'x', constructor: 1 }, '"constructor"'],
  [{ id: 'x', kind: 'c' }, 'a, b'],
  [{ id: 'x', date: '2026-02-30' }, '"date"'],
  [{ id: 'x', date: 'today' }, '"date"'],
  [{ id: 'x', time: '24:00' }, '"time"'],
  [{ id: 'x', count: 0 }, '1 to 5'],
  [{ id: 'x', count: 1.5 }, 'whole'],
  [{ id: 'x', count: '2' }, 'whole'],
  [{ id: 'x', on: 'yes' }, '"on"'],
  [{ id: 'x', days: 'mon' }, 'mon, tue'],
  [{ id: 'x', days: ['sun'] }, 'mon, tue'],
])('refuses %j', (args, said) => {
  expect(argumentProblem(schema, args)).toContain(said);
});

test('a tool prepares only arguments that fit', () => {
  const prepare = jest.fn((args: { id: string }) => ({ kind: 'read', data: args.id }) as const);
  const tool = defineTool<{ id: string }>('t', 'd', { id: { type: 'string' } }, ['id'], prepare);
  expect(tool.parameters).toMatchObject({ required: ['id'], additionalProperties: false });
  expect(tool.prepare({})).toEqual({ kind: 'refused', message: '"id" is missing.' });
  expect(prepare).not.toHaveBeenCalled();
  expect(tool.prepare({ id: 'x' })).toEqual({ kind: 'read', data: 'x' });
});
