import { Platform } from 'react-native';
import type { Reminder } from '@/core/reminders/plan';

const mockPackage = {
  AndroidImportance: { HIGH: 6 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  setNotificationChannelAsync: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getAllScheduledNotificationsAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  cancelAllScheduledNotificationsAsync: jest.fn(),
  dismissAllNotificationsAsync: jest.fn(),
  getLastNotificationResponse: jest.fn(),
  clearLastNotificationResponse: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn(),
};
jest.mock('expo-notifications', () => mockPackage);

type Request = { identifier: string; content: { title: string; body: string; data: { at: number; path: string } }; trigger: any };
let waiting: Map<string, Request>;
let calls: string[];

// What is running is module state, so each test loads its own copy.
function fresh(): typeof import('@/core/reminders/reminders').reminders {
  let loaded: any;
  jest.isolateModules(() => {
    loaded = require('@/core/reminders/reminders');
  });
  return loaded.reminders;
}

const later = Date.now() + 3_600_000;
const reminder = (id: string): Reminder => ({ id, at: new Date(later), title: id, body: 'b', path: `/tasks?day=${id}` });
const ids = () => [...waiting.keys()];
const allow = (status: string, canAskAgain = true) => ({ status, canAskAgain, granted: true });

beforeEach(() => {
  jest.restoreAllMocks();
  jest.resetAllMocks();
  jest.replaceProperty(Platform, 'OS', 'ios');
  waiting = new Map();
  calls = [];
  mockPackage.getPermissionsAsync.mockImplementation(async () => allow('granted'));
  mockPackage.getAllScheduledNotificationsAsync.mockImplementation(async () => [...waiting.values()]);
  mockPackage.scheduleNotificationAsync.mockImplementation(async (request: Request) => {
    calls.push(`add ${request.identifier}`);
    await Promise.resolve();
    waiting.set(request.identifier, request);
  });
  mockPackage.cancelScheduledNotificationAsync.mockImplementation(async (id: string) => {
    calls.push(`cancel ${id}`);
    waiting.delete(id);
  });
  mockPackage.cancelAllScheduledNotificationsAsync.mockImplementation(async () => {
    calls.push('cancel all');
    waiting.clear();
  });
  mockPackage.dismissAllNotificationsAsync.mockResolvedValue(undefined);
  mockPackage.getLastNotificationResponse.mockReturnValue(null);
  mockPackage.addNotificationResponseReceivedListener.mockReturnValue({ remove: jest.fn() });
});

describe('sync', () => {
  test('plans at the time, and the same again changes nothing', async () => {
    const reminders = fresh();
    await reminders.sync([reminder('task:a')]);
    expect(waiting.get('task:a')).toEqual({
      identifier: 'task:a',
      content: { title: 'task:a', body: 'b', data: { path: '/tasks?day=task:a', at: later } },
      trigger: { type: 'date', date: new Date(later), channelId: undefined },
    });
    await reminders.sync([reminder('task:a')]);
    expect(calls).toEqual(['add task:a']);
    await reminders.sync([reminder('task:b')]);
    expect(ids()).toEqual(['task:b']);
  });

  test('runs never overlap, and the last state wins', async () => {
    const reminders = fresh();
    void reminders.sync([reminder('task:a'), reminder('task:b')]);
    void reminders.sync([reminder('task:c')]);
    await reminders.sync([reminder('task:d')]);
    expect(ids()).toEqual(['task:d']);
    expect(calls).toEqual(['add task:d']);
  });

  test('a run still going at sign-out plans nothing afterwards', async () => {
    const reminders = fresh();
    let signedOut: Promise<void> | undefined;
    mockPackage.scheduleNotificationAsync.mockImplementation(async (request: Request) => {
      signedOut ??= reminders.cancelAll();
      await Promise.resolve();
      waiting.set(request.identifier, request);
    });
    await reminders.sync([reminder('task:a'), reminder('task:b')]);
    await signedOut;
    expect(mockPackage.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    expect(ids()).toEqual([]);
    expect(mockPackage.dismissAllNotificationsAsync).toHaveBeenCalled();
    expect(mockPackage.clearLastNotificationResponse).toHaveBeenCalled();
  });

  test('works again after sign-out', async () => {
    const reminders = fresh();
    await reminders.cancelAll();
    await reminders.sync([reminder('task:a')]);
    expect(ids()).toEqual(['task:a']);
  });

  test('without permission nothing is planned, and what waits is cancelled', async () => {
    const reminders = fresh();
    await reminders.sync([reminder('task:a')]);
    mockPackage.getPermissionsAsync.mockImplementation(async () => allow('denied'));
    await reminders.sync([reminder('task:a'), reminder('task:b')]);
    expect(ids()).toEqual([]);
  });

  test('one that fails stops neither the others nor the next run', async () => {
    const reminders = fresh();
    mockPackage.scheduleNotificationAsync.mockRejectedValueOnce(new Error('no'));
    await reminders.sync([reminder('task:a'), reminder('task:b')]);
    expect(ids()).toEqual(['task:b']);
    mockPackage.getAllScheduledNotificationsAsync.mockRejectedValueOnce(new Error('no'));
    await reminders.sync([reminder('task:a')]);
    await reminders.sync([reminder('task:a')]);
    expect(ids()).toEqual(['task:a']);
  });
});

describe('the Android channel', () => {
  beforeEach(() => void jest.replaceProperty(Platform, 'OS', 'android'));

  test('is used when it could be made', async () => {
    mockPackage.setNotificationChannelAsync.mockResolvedValue({ id: 'reminders' });
    await fresh().sync([reminder('task:a')]);
    expect(waiting.get('task:a')!.trigger.channelId).toBe('reminders');
  });

  test('refused, as in Expo Go, reminders do without it', async () => {
    mockPackage.setNotificationChannelAsync.mockRejectedValue(new Error('refused'));
    mockPackage.requestPermissionsAsync.mockResolvedValue(allow('granted'));
    const reminders = fresh();
    expect(await reminders.ask()).toBe(true);
    await reminders.sync([reminder('task:a')]);
    expect(waiting.get('task:a')!.trigger.channelId).toBeUndefined();
    expect(mockPackage.setNotificationChannelAsync).toHaveBeenCalledTimes(1);
  });
});

test.each([
  ['granted', true, 'granted'],
  // Never asked, or switched off in the phone's settings.
  ['denied', true, 'askable'],
  ['undetermined', true, 'askable'],
  ['denied', false, 'denied'],
])('permission %s, can ask again %s: %s', async (status, canAskAgain, expected) => {
  mockPackage.getPermissionsAsync.mockResolvedValue(allow(status, canAskAgain));
  expect(await fresh().permission()).toBe(expected);
});

test('a refusal is false', async () => {
  mockPackage.requestPermissionsAsync.mockResolvedValue(allow('denied'));
  expect(await fresh().ask()).toBe(false);
});

describe('a tap', () => {
  const tap = (id: string, date: number, data: object = { path: '/tasks' }) => ({ notification: { date, request: { identifier: id, content: { data } } } });

  test('that started the app opens its path once, even when it comes again', () => {
    const open = jest.fn();
    mockPackage.getLastNotificationResponse.mockReturnValue(tap('a', 1));
    const reminders = fresh();
    reminders.onTap(open);
    mockPackage.addNotificationResponseReceivedListener.mock.calls[0][0](tap('a', 1));
    reminders.onTap(open);
    expect(open.mock.calls).toEqual([['/tasks']]);
    expect(mockPackage.clearLastNotificationResponse).toHaveBeenCalled();
  });

  test('while the app is open opens its path, until it is no longer listened to', () => {
    const open = jest.fn();
    const remove = jest.fn();
    mockPackage.addNotificationResponseReceivedListener.mockReturnValue({ remove });
    const stop = fresh().onTap(open);
    const listener = mockPackage.addNotificationResponseReceivedListener.mock.calls[0][0];
    listener(tap('a', 1));
    listener(tap('b', 2));
    listener(tap('c', 3, {}));
    expect(open).toHaveBeenCalledTimes(2);
    stop();
    expect(remove).toHaveBeenCalled();
  });
});
