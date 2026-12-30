import { savedSwitch } from '@/core/savedSwitch';

const notice = savedSwitch('missedNotice', true);

/** Whether to give notice of missed tasks. It belongs to the phone, so signing out keeps it. */
export const setMissedNotice = notice.set;

/** On unless it was switched off. Undefined until the saved choice has been read. */
export const useMissedNotice = notice.useValue;
