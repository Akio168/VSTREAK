import { savedSwitch } from '@/core/savedSwitch';

const calendarSwitch = savedSwitch('phoneCalendar', false);

/** Whether tasks go to the phone's calendar. Signing out turns it off: the next person has not agreed to it. */
export const setCalendarSwitch = calendarSwitch.set;

/** Off unless it was switched on. Undefined until the saved choice has been read. */
export const useCalendarSwitch = calendarSwitch.useValue;
