// The only file that imports the package. Its scheduling does not exist on the web.
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { planReminders, type Reminder } from '@/core/reminders/plan';

/** `askable`: not allowed, but the phone may still show its question. */
export type Permission = 'granted' | 'askable' | 'denied';

const WEB = Platform.OS === 'web';
const CHANNEL = 'reminders';
const ignore = () => undefined;

let channel: Promise<string | undefined> | undefined;

/** Expo Go refuses to make a channel. Without one, Android uses the package's own. */
function channelId(): Promise<string | undefined> {
  channel ??=
    Platform.OS === 'android'
      ? Notifications.setNotificationChannelAsync(CHANNEL, {
          name: 'Reminders',
          importance: Notifications.AndroidImportance.HIGH,
        }).then((made) => (made ? CHANNEL : undefined), ignore)
      : Promise.resolve(undefined);
  return channel;
}

// `status` also counts notifications that were switched off in the phone's settings; `granted` does not.
const permissionOf = ({ status, canAskAgain }: Notifications.NotificationPermissionsStatus): Permission =>
  status === 'granted' ? 'granted' : canAskAgain ? 'askable' : 'denied';

async function permission(): Promise<Permission> {
  return WEB ? 'denied' : Notifications.getPermissionsAsync().then(permissionOf, () => 'denied');
}

/** Shows the phone's question, if it still may. True when reminders are allowed. */
async function ask(): Promise<boolean> {
  if (WEB) return false;
  // Android asks nothing before there is a channel.
  await channelId();
  return Notifications.requestPermissionsAsync().then((response) => permissionOf(response) === 'granted', () => false);
}

// What the phone should hold next: these reminders, or nothing at all. One run at a time works towards the latest.
let next: Reminder[] | 'none' | undefined;
let running: Promise<void> | undefined;

function hold(state: Reminder[] | 'none'): Promise<void> {
  if (WEB) return Promise.resolve();
  next = state;
  running ??= run();
  return running;
}

async function run(): Promise<void> {
  while (next) {
    const state = next;
    next = undefined;
    // What failed is made good by the next run, which starts from what is really waiting.
    await (state === 'none' ? clear() : apply(state)).catch(ignore);
  }
  running = undefined;
}

async function apply(wanted: Reminder[]): Promise<void> {
  const allowed = (await permission()) === 'granted';
  const waiting = (await Notifications.getAllScheduledNotificationsAsync()).map(({ identifier, content }) => ({
    id: identifier,
    // iOS keeps the seconds left instead of the time, so the time goes along with it.
    at: Number(content.data?.at),
    title: content.title ?? '',
    body: content.body ?? '',
  }));
  const { add, cancel } = planReminders(allowed ? wanted : [], waiting, new Date());
  const made = add.length > 0 ? await channelId() : undefined;
  const steps = [
    ...cancel.map((id) => () => Notifications.cancelScheduledNotificationAsync(id)),
    ...add.map(({ id, at, title, body, path }) => () =>
      Notifications.scheduleNotificationAsync({
        identifier: id,
        content: { title, body, data: { path, at: at.getTime() } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: made },
      }),
    ),
  ];
  for (const step of steps) {
    // Something newer is wanted, or the user has signed out.
    if (next) return;
    await step().catch(ignore);
  }
}

/** Also those already shown, whose titles the next person would see, and a tap that was not followed. */
async function clear(): Promise<void> {
  await Promise.allSettled([Notifications.cancelAllScheduledNotificationsAsync(), Notifications.dismissAllNotificationsAsync()]);
  Notifications.clearLastNotificationResponse();
}

let followed: string | undefined;

/** Calls `open` with the path of each tapped reminder, also of the tap that started the app. */
function onTap(open: (path: string) => void): () => void {
  if (WEB) return ignore;
  const follow = (response: Notifications.NotificationResponse | null) => {
    if (!response) return;
    const { request, date } = response.notification;
    // The tap that started the app can come twice: as the last one, and as a new one.
    const tap = `${request.identifier}:${date}`;
    Notifications.clearLastNotificationResponse();
    const path = request.content.data?.path;
    if (tap === followed || typeof path !== 'string') return;
    followed = tap;
    open(path);
  };
  follow(Notifications.getLastNotificationResponse());
  const subscription = Notifications.addNotificationResponseReceivedListener(follow);
  return () => subscription.remove();
}

export const reminders = {
  permission,
  ask,
  /** Makes these the waiting reminders. Runs never overlap, and the last call wins. */
  sync: (wanted: Reminder[]) => hold(wanted),
  /** For sign-out. A run that is still going plans nothing more. */
  cancelAll: () => hold('none'),
  onTap,
};
