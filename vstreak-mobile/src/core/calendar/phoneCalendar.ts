// The only file that loads the package. It must not be loaded where its native part is missing, as in Expo Go.
import { isRunningInExpoGo, requireOptionalNativeModule } from 'expo';
import type { ExpoCalendar } from 'expo-calendar';
import { Platform } from 'react-native';
import { planEvents, type CalendarEvent } from '@/core/calendar/plan';
import type { Permission } from '@/core/usePermission';
import { palettes } from '@/ui/theme';

/** Android only until it has been tried on an iPhone, which has no local calendars to tell ours by. */
const available = Platform.OS === 'android' && !isRunningInExpoGo() && requireOptionalNativeModule('CalendarNext') !== null;
const load = () => require('expo-calendar') as typeof import('expo-calendar');

const NAME = 'VSTREAK';
/** Events are looked for this far back and ahead. One outside it would be added again by every run. */
const REACH_MS = 400 * 24 * 60 * 60_000;
const ignore = () => undefined;

const permissionOf = ({ status, canAskAgain }: { status: string; canAskAgain: boolean }): Permission =>
  status === 'granted' ? 'granted' : canAskAgain ? 'askable' : 'denied';

async function permission(): Promise<Permission> {
  return available ? load().getCalendarPermissions().then(permissionOf, () => 'denied') : 'denied';
}

/** Shows the phone's question, if it still may. True when access is allowed, and then what waited for it is done. */
async function ask(): Promise<boolean> {
  if (!available) return false;
  const allowed = await load().requestCalendarPermissions().then((response) => permissionOf(response) === 'granted', () => false);
  if (allowed && latest) void hold(latest);
  return allowed;
}

// What the calendar should hold: these events, or no calendar at all. One run at a time works towards the latest.
let latest: CalendarEvent[] | 'none' | undefined;
let next: CalendarEvent[] | 'none' | undefined;
let running: Promise<void> | undefined;

function hold(state: CalendarEvent[] | 'none'): Promise<void> {
  if (!available) return Promise.resolve();
  latest = next = state;
  running ??= run();
  return running;
}

async function run(): Promise<void> {
  while (next) {
    const state = next;
    next = undefined;
    // What failed is made good by the next run, which starts from what is really there.
    await apply(state).catch(ignore);
  }
  running = undefined;
}

async function apply(state: CalendarEvent[] | 'none'): Promise<void> {
  if ((await permission()) !== 'granted') return;
  // By its account on this phone, not by its title: another account may have a calendar with this name.
  const own = (await load().getCalendars()).filter(({ source }) => source?.isLocalAccount && source.name === NAME);
  if (state === 'none') {
    for (const calendar of own) await calendar.delete().catch(ignore);
    return;
  }
  if (next) return;
  const calendar = own[0] ?? (await create());
  // The phone does not list the events of a calendar that the user has hidden, so all would be added again.
  if (calendar.isVisible === false) return;
  const now = Date.now();
  const held = (await calendar.listEvents(new Date(now - REACH_MS), new Date(now + REACH_MS))).map((event) => ({
    event,
    title: event.title,
    start: new Date(event.startDate),
    end: new Date(event.endDate),
    allDay: event.allDay,
  }));
  const { add, remove } = planEvents(state, held);
  const steps = [
    ...remove.map(({ event }) => () => event.delete()),
    ...add.map(({ title, start, end, allDay }) => () =>
      calendar.createEvent({
        title,
        startDate: start,
        endDate: end,
        allDay,
        // Android keeps whole days in UTC. The package would give them the phone's time zone.
        ...(allDay && { timeZone: 'UTC', endTimeZone: 'UTC' }),
        alarms: [],
      }),
    ),
  ];
  for (const step of steps) {
    // Something newer is wanted, or the user has signed out.
    if (next) return;
    await step().catch(ignore);
  }
}

function create(): Promise<ExpoCalendar> {
  const { CalendarAccessLevel, createCalendar, EntityTypes } = load();
  return createCalendar({
    title: NAME,
    name: NAME,
    color: palettes.light.task,
    entityType: EntityTypes.EVENT,
    source: { isLocalAccount: true, name: NAME, type: 'LOCAL' },
    ownerAccount: NAME,
    accessLevel: CalendarAccessLevel.OWNER,
  });
}

/** VSTREAK's own calendar in the phone's calendar app. Nothing is read from the others, and nothing in them changes. */
export const phoneCalendar = {
  /** False in Expo Go, where the setting is not shown. */
  available,
  permission,
  ask,
  /** Makes these the events of the calendar. Runs never overlap, and the last call wins. */
  sync: (events: CalendarEvent[]) => hold(events),
  /** Deletes the calendar. A run that is still going adds nothing more. */
  remove: () => hold('none'),
};
