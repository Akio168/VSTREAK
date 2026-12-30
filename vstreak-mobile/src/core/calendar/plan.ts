/** One event in the phone's calendar. One that takes the whole day runs from midnight to midnight in UTC. */
export type CalendarEvent = { title: string; start: Date; end: Date; allDay: boolean };

const keyOf = ({ title, start, end, allDay }: CalendarEvent) => JSON.stringify([start.getTime(), end.getTime(), allDay, title]);

/**
 * What to change so that the calendar holds the wanted events and nothing else. Events are told apart by what they
 * say, so a changed one is removed and added, and nothing about VSTREAK has to be written into them.
 */
export function planEvents<Held extends CalendarEvent>(
  wanted: CalendarEvent[],
  held: Held[],
): { add: CalendarEvent[]; remove: Held[] } {
  const spare = new Map<string, Held[]>();
  held.forEach((event) => spare.set(keyOf(event), [...(spare.get(keyOf(event)) ?? []), event]));
  const add = wanted.filter((event) => !spare.get(keyOf(event))?.shift());
  return { add, remove: [...spare.values()].flat() };
}
