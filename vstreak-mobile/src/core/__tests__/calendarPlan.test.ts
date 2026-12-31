import { planEvents, type CalendarEvent } from '@/core/calendar/plan';

const event = (title: string, hour = 9, extra: Partial<CalendarEvent> = {}): CalendarEvent => ({
  title,
  start: new Date(Date.UTC(2026, 11, 28, hour)),
  end: new Date(Date.UTC(2026, 11, 28, hour, 30)),
  allDay: false,
  ...extra,
});
const held = (id: string, e: CalendarEvent) => ({ ...e, id });

test('adds what is missing and leaves what is there', () => {
  expect(planEvents([event('a'), event('b')], [held('1', event('a'))])).toEqual({ add: [event('b')], remove: [] });
});

test('removes what is no longer wanted', () => {
  expect(planEvents([], [held('1', event('a'))])).toEqual({ add: [], remove: [held('1', event('a'))] });
});

test.each<[string, CalendarEvent]>([
  ['title', event('✓ a')],
  ['time', event('a', 10)],
  ['end', event('a', 9, { end: new Date(Date.UTC(2026, 11, 28, 11)) })],
  ['kind', event('a', 9, { allDay: true })],
])('a changed %s replaces the event', (_what, changed) => {
  expect(planEvents([changed], [held('1', event('a'))])).toEqual({ add: [changed], remove: [held('1', event('a'))] });
});

test('two equal tasks have two events, and a third one is removed', () => {
  const two = [event('a'), event('a')];
  expect(planEvents(two, [held('1', event('a'))]).add).toHaveLength(1);
  expect(planEvents(two, ['1', '2', '3'].map((id) => held(id, event('a'))))).toEqual({ add: [], remove: [held('3', event('a'))] });
});
