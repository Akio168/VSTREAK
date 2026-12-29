/** One notification on this phone. `path` is the screen that a tap opens. */
export type Reminder = { id: string; at: Date; title: string; body: string; path: string };

export type Waiting = { id: string; at: number; title: string; body: string };

/** Those that may be cancelled one by one. */
const OWNED = ['task:', 'missed:'];

/**
 * What to change so that the wanted reminders are the ones waiting. A changed one is only added: the same identifier
 * replaces it. One whose time has passed is not added, but if it is wanted and still waiting it is not cancelled
 * either: Android can deliver it minutes late.
 */
export function planReminders(wanted: Reminder[], waiting: Waiting[], now: Date): { add: Reminder[]; cancel: string[] } {
  const planned = new Map(waiting.map((w) => [w.id, w]));
  const wantedAt = new Map(wanted.map((r) => [r.id, r.at.getTime()]));
  return {
    add: wanted.filter((r) => {
      const w = planned.get(r.id);
      return r.at > now && !(w && w.at === r.at.getTime() && w.title === r.title && w.body === r.body);
    }),
    cancel: waiting
      .filter(({ id, at }) => {
        const wantedTime = wantedAt.get(id);
        const replaced = wantedTime !== undefined && wantedTime > now.getTime();
        return OWNED.some((prefix) => id.startsWith(prefix)) && !replaced && at !== wantedTime;
      })
      .map((w) => w.id),
  };
}
