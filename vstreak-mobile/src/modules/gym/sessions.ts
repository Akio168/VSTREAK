import type { GymSession, GymSet } from '@/modules/gym/types';

export const SESSION_GAP_MS = 3 * 60 * 60 * 1000;

/** Latest set time (ms) per session id. */
export function lastSetTimes(sets: readonly GymSet[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const s of sets) {
    const t = Date.parse(s.performedAt);
    const current = map.get(s.sessionId);
    if (current === undefined || t > current) map.set(s.sessionId, t);
  }
  return map;
}

/**
 * The session a new set should join: the most recent one, if it is an auto session or an open manual one
 * and its last activity is under three hours old. Otherwise null (start a new auto session).
 */
export function pickSession(sessions: readonly GymSession[], lastSet: Map<string, number>, now: Date): GymSession | null {
  if (sessions.length === 0) return null;
  const latest = [...sessions].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))[0];
  if (latest.mode === 'manual' && latest.endedAt !== null) return null;
  const lastActivity = Math.max(
    Date.parse(latest.startedAt),
    latest.endedAt ? Date.parse(latest.endedAt) : 0,
    lastSet.get(latest.id) ?? 0,
  );
  return now.getTime() - lastActivity < SESSION_GAP_MS ? latest : null;
}

export function newAutoSession(id: string, now: Date, localDate: string): GymSession {
  const iso = now.toISOString();
  return { id, localDate, startedAt: iso, endedAt: iso, mode: 'auto', caloriesKcal: null, caloriesSource: null };
}

/** An auto session's end follows its latest set but never moves backwards. Manual sessions are returned unchanged. */
export function extendAutoSession(session: GymSession, performedAt: string): GymSession {
  if (session.mode !== 'auto') return session;
  const end = session.endedAt && Date.parse(session.endedAt) > Date.parse(performedAt) ? session.endedAt : performedAt;
  return { ...session, endedAt: end };
}
