import type { CalendarEvent } from '@/core/calendar/plan';

let mockOS = 'android';
let mockExpoGo = false;
let mockNative: object | null = {};
jest.mock('react-native', () => ({
  Platform: {
    get OS() {
      return mockOS;
    },
  },
}));
jest.mock('@/ui/theme', () => ({ palettes: { light: { task: '#123456' } } }));
jest.mock('expo', () => ({ isRunningInExpoGo: () => mockExpoGo, requireOptionalNativeModule: () => mockNative }));

const mockLoaded = jest.fn();
const mockPackage = {
  CalendarAccessLevel: { OWNER: 'owner' },
  EntityTypes: { EVENT: 'event' },
  getCalendarPermissions: jest.fn(),
  requestCalendarPermissions: jest.fn(),
  getCalendars: jest.fn(),
  createCalendar: jest.fn(),
};
jest.mock('expo-calendar', () => {
  mockLoaded();
  return mockPackage;
});

type Held = { title: string; startDate: string; endDate: string; allDay: boolean; delete: () => Promise<void> };
let calendars: any[];
let calls: string[];

function calendar(title: string, source: object, isVisible = true) {
  const events: Held[] = [];
  const made: any = {
    title,
    source,
    isVisible,
    events,
    // As on the phone: only what lies in the range, and nothing of a hidden calendar.
    listEvents: jest.fn(async (from: Date, to: Date) =>
      made.isVisible ? events.filter((e) => new Date(e.endDate) >= from && new Date(e.startDate) <= to) : [],
    ),
    createEvent: jest.fn(async (details: any) => {
      calls.push(`add ${details.title}`);
      await Promise.resolve();
      const event: Held = {
        ...details,
        startDate: details.startDate.toISOString(),
        endDate: details.endDate.toISOString(),
        delete: async () => {
          calls.push(`remove ${details.title}`);
          events.splice(events.indexOf(event), 1);
        },
      };
      events.push(event);
    }),
    delete: jest.fn(async () => {
      calls.push(`delete ${title}`);
      calendars = calendars.filter((c) => c !== made);
    }),
  };
  return made;
}

// What is running is module state, so each test loads its own copy.
function fresh(): typeof import('@/core/calendar/phoneCalendar').phoneCalendar {
  let loaded: any;
  jest.isolateModules(() => {
    loaded = require('@/core/calendar/phoneCalendar');
  });
  return loaded.phoneCalendar;
}

const event = (title: string, days = 1): CalendarEvent => {
  const start = Date.now() + days * 86_400_000;
  return { title, start: new Date(start), end: new Date(start + 1_800_000), allDay: false };
};
const titles = () => calendars.find((c) => c.source.isLocalAccount)?.events.map((e: Held) => e.title);
const allow = (status: string, canAskAgain = true) => ({ status, canAskAgain });
const local = { isLocalAccount: true, name: 'VSTREAK' };

beforeEach(() => {
  jest.restoreAllMocks();
  jest.resetAllMocks();
  mockOS = 'android';
  mockExpoGo = false;
  mockNative = {};
  calendars = [calendar('Work', { isLocalAccount: false, name: 'a@example.com' }), calendar('VSTREAK', { isLocalAccount: false, name: 'a@example.com' })];
  calls = [];
  mockPackage.getCalendarPermissions.mockResolvedValue(allow('granted'));
  mockPackage.getCalendars.mockImplementation(async () => calendars);
  mockPackage.createCalendar.mockImplementation(async ({ title, source }: any) => {
    const made = calendar(title, source);
    calendars.push(made);
    return made;
  });
});

describe('where there is no calendar package', () => {
  test.each<[string, () => void]>([
    ['Expo Go', () => (mockExpoGo = true)],
    ['a build made without it', () => (mockNative = null)],
    ['an iPhone, for now', () => (mockOS = 'ios')],
    ['the web', () => (mockOS = 'web')],
  ])('%s never loads it', async (_where, set) => {
    set();
    const phoneCalendar = fresh();
    expect(phoneCalendar.available).toBe(false);
    await phoneCalendar.sync([event('a')]);
    await phoneCalendar.remove();
    expect(await phoneCalendar.permission()).toBe('denied');
    expect(await phoneCalendar.ask()).toBe(false);
    expect(mockLoaded).not.toHaveBeenCalled();
  });
});

describe('sync', () => {
  test('makes its own calendar once and touches no other, also not one with the same name', async () => {
    const phoneCalendar = fresh();
    expect(phoneCalendar.available).toBe(true);
    await phoneCalendar.sync([event('a')]);
    await phoneCalendar.sync([event('b')]);
    expect(mockPackage.createCalendar).toHaveBeenCalledTimes(1);
    expect(mockPackage.createCalendar.mock.calls[0][0]).toMatchObject({ title: 'VSTREAK', source: local });
    expect(titles()).toEqual(['b']);
    expect(calls).toEqual(['add a', 'remove a', 'add b']);
    for (const other of calendars.slice(0, 2)) expect(other.createEvent).not.toHaveBeenCalled();
  });

  test('has no alarms, and a whole day is in UTC', async () => {
    const whole = { title: 'a', start: new Date('2026-12-30T00:00:00Z'), end: new Date('2026-12-31T00:00:00Z'), allDay: true };
    await fresh().sync([whole]);
    expect(calendars[2].createEvent).toHaveBeenCalledWith({
      title: 'a',
      startDate: whole.start,
      endDate: whole.end,
      allDay: true,
      timeZone: 'UTC',
      endTimeZone: 'UTC',
      alarms: [],
    });
  });

  test('the same again changes nothing, from a month ago to a year ahead', async () => {
    const phoneCalendar = fresh();
    const list = [event('old', -31), event('now', 0), event('far', 366)];
    await phoneCalendar.sync(list);
    await phoneCalendar.sync(list);
    expect(calls).toEqual(['add old', 'add now', 'add far']);
  });

  test('leaves a hidden calendar as it is, because its events cannot be read', async () => {
    const phoneCalendar = fresh();
    await phoneCalendar.sync([event('a')]);
    calendars[2].isVisible = false;
    await phoneCalendar.sync([event('a'), event('b')]);
    expect(calls).toEqual(['add a']);
  });

  test('runs never overlap, and the last state wins', async () => {
    const phoneCalendar = fresh();
    void phoneCalendar.sync([event('a'), event('b')]);
    void phoneCalendar.sync([event('c')]);
    await phoneCalendar.sync([event('d')]);
    expect(calls).toEqual(['add d']);
    expect(mockPackage.createCalendar).toHaveBeenCalledTimes(1);
  });

  test('one that fails stops neither the others nor the next run', async () => {
    const phoneCalendar = fresh();
    await phoneCalendar.sync([]);
    calendars[2].createEvent.mockRejectedValueOnce(new Error('no'));
    await phoneCalendar.sync([event('a'), event('b')]);
    expect(titles()).toEqual(['b']);
    mockPackage.getCalendars.mockRejectedValueOnce(new Error('no'));
    await phoneCalendar.sync([event('a')]);
    await phoneCalendar.sync([event('a')]);
    expect(titles()).toEqual(['a']);
  });
});

describe('remove', () => {
  test('deletes only its own calendar, and it can come back', async () => {
    const phoneCalendar = fresh();
    await phoneCalendar.sync([event('a')]);
    await phoneCalendar.remove();
    expect(calls).toEqual(['add a', 'delete VSTREAK']);
    expect(calendars).toHaveLength(2);
    await phoneCalendar.sync([event('b')]);
    expect(titles()).toEqual(['b']);
  });

  test('a run still going at sign-out adds nothing afterwards', async () => {
    const phoneCalendar = fresh();
    let signedOut: Promise<void> | undefined;
    mockPackage.createCalendar.mockImplementation(async ({ title, source }: any) => {
      signedOut ??= phoneCalendar.remove();
      calendars.push(calendar(title, source));
      return calendars.at(-1);
    });
    await phoneCalendar.sync([event('a')]);
    await signedOut;
    expect(calls).toEqual(['delete VSTREAK']);
  });
});

describe('permission', () => {
  test.each([
    ['granted', true, 'granted'],
    ['undetermined', true, 'askable'],
    ['denied', true, 'askable'],
    ['denied', false, 'denied'],
  ])('%s, can ask again %s: %s', async (status, canAskAgain, expected) => {
    mockPackage.getCalendarPermissions.mockResolvedValue(allow(status, canAskAgain));
    expect(await fresh().permission()).toBe(expected);
  });

  test('without it nothing is read or made, and once it is given the waiting tasks are added', async () => {
    mockPackage.getCalendarPermissions.mockResolvedValue(allow('undetermined'));
    const phoneCalendar = fresh();
    await phoneCalendar.sync([event('a')]);
    expect(mockPackage.getCalendars).not.toHaveBeenCalled();
    mockPackage.requestCalendarPermissions.mockImplementation(async () => {
      mockPackage.getCalendarPermissions.mockResolvedValue(allow('granted'));
      return allow('granted');
    });
    expect(await phoneCalendar.ask()).toBe(true);
    await new Promise((resolve) => setImmediate(resolve));
    expect(calls).toEqual(['add a']);
  });

  test('a refusal is false and adds nothing', async () => {
    mockPackage.getCalendarPermissions.mockResolvedValue(allow('denied'));
    mockPackage.requestCalendarPermissions.mockResolvedValue(allow('denied'));
    const phoneCalendar = fresh();
    await phoneCalendar.sync([event('a')]);
    expect(await phoneCalendar.ask()).toBe(false);
    expect(calls).toEqual([]);
  });
});
