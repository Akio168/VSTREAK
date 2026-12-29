// The line over the New task button: what was just done, with Undo, or why something was not done. One for the module,
// so that a form or sheet that closes can leave its Undo on the Tasks screen. Only the latest action can be undone.
import { useSyncExternalStore } from 'react';
import type { ActionResult } from '@/core/actions';
import type { Change } from '@/modules/tasks/state';

export type Notice = { text: string; userId?: string; result?: Extract<ActionResult<Change>, { ok: true }> };

const listeners = new Set<() => void>();
let current: Notice | null = null;

function set(next: Notice | null): void {
  current = next;
  listeners.forEach((listener) => listener());
}

/** Offers Undo for what was done, or says why it was refused. An action that wrote nothing leaves the notice alone. */
export function report(result: ActionResult<Change>, text: string): void {
  if (!result.ok) set({ text: result.message });
  else if (result.writes.length > 0) set({ text, result, userId: String(result.writes[0].row.user_id) });
}

export const clearNotice = () => set(null);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The notice for this user: another one's names a task, so it is not shown. */
export function useNotice(userId: string | undefined): Notice | null {
  const notice = useSyncExternalStore(subscribe, () => current);
  return notice?.userId === undefined || notice.userId === userId ? notice : null;
}
