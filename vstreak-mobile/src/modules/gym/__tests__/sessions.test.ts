import {
  extendAutoSession,
  lastSetTimes,
  newAutoSession,
  pickSession,
  SESSION_GAP_MS,
} from '@/modules/gym/sessions';
import type { GymSession, GymSet } from '@/modules/gym/types';

const session = (over: Partial<GymSession> & { id: string }): GymSession => ({
  localDate: '2026-12-22',
  startedAt: '2026-12-22T10:00:00Z',
  endedAt: '2026-12-22T10:00:00Z',
  mode: 'auto',
  caloriesKcal: null,
  caloriesSource: null,
  ...over,
});

const aSet = (sessionId: string, performedAt: string): GymSet => ({
  id: `${sessionId}-${performedAt}`,
  sessionId,
  exerciseId: 'ex',
  weightKg: 100,
  reps: 5,
  isWarmup: false,
  performedAt,
  localDate: '2026-12-22',
  createdAt: performedAt,
});

const at = (iso: string) => new Date(iso);

test('the gap is three hours', () => {
  expect(SESSION_GAP_MS).toBe(3 * 60 * 60 * 1000);
});

test('lastSetTimes maps each session to its latest set time', () => {
  const map = lastSetTimes([aSet('a', '2026-12-22T10:00:00Z'), aSet('a', '2026-12-22T10:30:00Z'), aSet('b', '2026-12-22T09:00:00Z')]);
  expect(map.get('a')).toBe(Date.parse('2026-12-22T10:30:00Z'));
  expect(map.get('b')).toBe(Date.parse('2026-12-22T09:00:00Z'));
});

test('no sessions means no pick', () => {
  expect(pickSession([], new Map(), at('2026-12-22T10:00:00Z'))).toBeNull();
});

test('joins the latest auto session when its last activity is under three hours old', () => {
  const s = session({ id: 'a' });
  const last = new Map([['a', Date.parse('2026-12-22T10:30:00Z')]]);
  expect(pickSession([s], last, at('2026-12-22T13:29:00Z'))?.id).toBe('a');
});

test('starts a new session at exactly three hours or more', () => {
  const s = session({ id: 'a' });
  const last = new Map([['a', Date.parse('2026-12-22T10:30:00Z')]]);
  expect(pickSession([s], last, at('2026-12-22T13:30:00Z'))).toBeNull();
});

test('a session with no sets uses its start time as its last activity', () => {
  const s = session({ id: 'a', startedAt: '2026-12-22T10:00:00Z' });
  expect(pickSession([s], new Map(), at('2026-12-22T12:00:00Z'))?.id).toBe('a');
  expect(pickSession([s], new Map(), at('2026-12-22T13:00:00Z'))).toBeNull();
});

test('only the most recent session is considered', () => {
  const old = session({ id: 'old', startedAt: '2026-12-22T06:00:00Z' });
  const recent = session({ id: 'recent', startedAt: '2026-12-22T12:00:00Z' });
  const last = new Map([
    ['old', Date.parse('2026-12-22T06:30:00Z')],
    ['recent', Date.parse('2026-12-22T12:00:00Z')],
  ]);
  expect(pickSession([old, recent], last, at('2026-12-22T12:30:00Z'))?.id).toBe('recent');
});

test('a finished manual session is never joined, but an open one is', () => {
  const done = session({ id: 'm', mode: 'manual', endedAt: '2026-12-22T10:50:00Z' });
  expect(pickSession([done], new Map(), at('2026-12-22T11:00:00Z'))).toBeNull();
  const open = session({ id: 'm', mode: 'manual', endedAt: null });
  expect(pickSession([open], new Map(), at('2026-12-22T11:00:00Z'))?.id).toBe('m');
});

test('newAutoSession starts and ends at the first set', () => {
  const s = newAutoSession('id1', at('2026-12-22T10:00:00Z'), '2026-12-22');
  expect(s).toEqual({
    id: 'id1',
    localDate: '2026-12-22',
    startedAt: '2026-12-22T10:00:00.000Z',
    endedAt: '2026-12-22T10:00:00.000Z',
    mode: 'auto',
    caloriesKcal: null,
    caloriesSource: null,
  });
});

test('extendAutoSession moves the end of an auto session only', () => {
  const auto = session({ id: 'a' });
  expect(extendAutoSession(auto, '2026-12-22T10:20:00.000Z').endedAt).toBe('2026-12-22T10:20:00.000Z');
  const manual = session({ id: 'm', mode: 'manual', endedAt: null });
  expect(extendAutoSession(manual, '2026-12-22T10:20:00.000Z')).toBe(manual);
});

test('extendAutoSession never moves the end backwards', () => {
  const s = session({ id: 'a', startedAt: '2026-12-22T10:00:00Z', endedAt: '2026-12-22T11:00:00Z' });
  expect(extendAutoSession(s, '2026-12-22T10:30:00.000Z').endedAt).toBe('2026-12-22T11:00:00Z');
  expect(extendAutoSession(s, '2026-12-22T11:30:00.000Z').endedAt).toBe('2026-12-22T11:30:00.000Z');
});

test('the end of a long auto session counts as activity when its sets are not loaded', () => {
  const s = session({ id: 'a', startedAt: '2026-12-22T06:00:00Z', endedAt: '2026-12-22T11:00:00Z' });
  expect(pickSession([s], new Map(), at('2026-12-22T13:00:00Z'))?.id).toBe('a');
  expect(pickSession([s], new Map(), at('2026-12-22T14:00:00Z'))).toBeNull();
});
