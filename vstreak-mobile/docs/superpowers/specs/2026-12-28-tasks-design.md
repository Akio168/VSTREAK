# Tasks Module Design

Date: 2026-12-28
Status: the mockup and decisions 4 to 8 of section 13 approved on 2026-12-28; the others are open. Until they are made, the text describes the recommended choice.
Builds on: `2026-12-20-vstreak-mobile-design.md` (main design), the Tasks phone of `docs/design/ink-modules-mockup.html`, and the XP rules in `CLAUDE.md`.

## 1. Scope

A new module, `tasks`, with its own tab: tasks on a week and month calendar, repeats, missed tasks that stay in view until they are dealt with, reminders on the phone, XP, levels and a day streak.

| Phase | Content | Waits for |
|---|---|---|
| 1 | Tasks, calendar, missed, repeats, XP, streak | mockup approval, one hosted migration |
| 2 | Reminders | approval of one package |
| 3 | Tasks in the phone calendar | a development build, section 10 |

The calendar of phases 1 and 2 is the app's own. Phase 3 also puts the tasks in the phone's calendar. Phases 1 and 2 are in one plan; phase 1 is complete without reminders.

Not included: subtasks, notes, shared tasks, monthly repeats, custom categories, push notifications from a server, showing the phone's events in VSTREAK, a card on Today (it belongs to the combined Today).

## 2. What the user can do

- **Add a task:** title, day, optional time, category (General, Study, Coding, Fitness, Work, Personal), repeat (never, daily, chosen weekdays), and a reminder when there is a time. The day starts at the one selected and cannot be in the past.
- **Tick and untick** a task of today or of a past day. A task of a later day cannot be ticked.
- **Move, skip or delete** a missed task.
- **Edit or delete** a task. For a repeating one the change is for the whole series; section 4 says what happens to past days.
- **See a week or a month,** and choose a day.
- **Let a finished workout tick a task,** with a switch in the form.

## 3. Tasks screen

| Part | Content |
|---|---|
| Header | "Veteran · 12-day streak" over the title. The level is shown by its name. |
| Week or Month | A segmented control. Week is Monday to Sunday; both can be paged. |
| Day | Number and a mark: done, open, or missed. The marks differ in shape, not only in colour. |
| Missed | Shown only when there are any, above the chosen day, with their number. Each row has "Move". |
| Chosen day | Its tasks: timed ones by time, then the others. |
| Button | "New task", the shared `FloatingButton`. |

**Changes to the mockup's Tasks phone**
- The missed mark uses the muscle colour, which means training. It becomes `danger`, with a different shape.
- "Phone calendar on" and the lecture row showed the phone's events, which was dropped (section 10). The assistant button belongs to the assistant. All are left out.
- It shows "Level 3", but levels have names.

**Colour.** One new token, `task`: dark `#7AA2FF`, light `#2F5FC4`, for done marks and ticks only.

**Day marks.** Done is a check (`task`), open a hollow ring (`textMuted`), missed a cross (`danger`). A day with several shows missed first, then open, then done. Today, when not selected, has an outline. On the selected day every mark is `onTint`, because on `tintFill` the coloured marks fail 3:1 in dark (`task` 2.49, `danger` 2.82) and only just pass in light (3.19, 3.01); the shape carries the meaning there.

| Contrast | Card | Screen background |
|---|---|---|
| `task`, dark | 7.26 | 8.44 |
| `task`, light | 5.91 | 5.38 |
| `danger`, dark | 6.41 | 7.45 |
| `danger`, light | 6.26 | 5.70 |

`onTint` on `tintFill` is 21.0 in dark and 18.86 in light.

**To be drawn:** week, month, new and edit form, the repeat and reminder choices, the move sheet, nothing planned, nothing planned this day, several missed, all done, loading, failed with retry, offline with waiting changes, reminders not allowed, largest text. Light and dark.

## 4. Days, repeats and missed tasks

- Day and time are stored as **local calendar date and minutes after midnight**, in the profile's time zone. "9:00 pm" stays 9:00 pm through clock changes.
- An **occurrence** is a task on one day. Occurrences are calculated, not stored. Only what happened to one is stored: `done`, `open` (unticked by the user), `moved` or `skipped`. Rows cannot be deleted, so there is also `none`, a status that means exactly what no row means.
- A stored occurrence can also be **dropped**: its task was moved to another day, skipped or deleted while it was unfinished, on that day or after it. The mark is separate from the status, because it stays when the task comes back and is ticked. Only undoing the move, skip or delete takes it away. A day that has not come yet is only planned: moving or deleting a task of a later day drops nothing, and neither does changing only the time.
- A task that is **unticked after its day is over**, on a day that already has a dropped occurrence, is stored as `open` and dropped. That tells it from a task that was undone when the day ended, so the day keeps its result, also when the task is ticked again. A task that was moved away and back, ticked and unticked, all on its own day, is stored in the same way, and counts the same.
- A dropped occurrence is also **missed for good** when its day was over and had already ended the streak. The day goes on ending the streak, even when the task is deleted or done late. Like dropped, only undoing that action takes the mark away. It does not bring the row back to Missed. When a task of such a day is ticked late, one dropped occurrence of that day takes the mark too, so that the day goes on ending the streak.
- **Overdue:** the time has passed but it is still that day. The row says "Overdue". **Missed:** the day has ended and it is not done, moved or skipped.
- Missed looks back 30 days for single tasks and 7 for repeating ones. A repeating task is **one** row with its latest missed day and "missed 3 times", so a neglected daily task does not fill the screen.
- **Move** offers today, tomorrow or a chosen day, and a time.
  - A single task that is not yet missed simply gets the new day. If it was due today, today's row becomes `none` and dropped.
  - A day of a repeating task that is not yet missed cannot be moved; the app says to edit the series.
  - A missed single task gets the new day, and the old day keeps the record `moved`.
  - A missed repeating task keeps its series. The latest missed day is recorded as `moved` and a single copy is made for the new day. Its older missed days become `skipped`.
- **Skip** clears a row; every missed day in it becomes `skipped`.
- **Editing a repeating task:** title, category, time and reminder change in place. These show on past days too, but change no result. Changing the repeat ends the series yesterday and starts a new one today, so past days keep their results. If today is already `done`, the old series ends today and the new one starts tomorrow; otherwise the same day could earn XP twice. If today is not done and the new repeat leaves today out, today is dropped. If it was unticked and the new series includes today, it stays unticked there.
- **Changing the day of a single task** in the form follows the rules of Move. A missed task can be corrected in other ways without choosing a new day.
- **Deleting a repeating task** ends it yesterday, or today if today is `done`. If today is cut off unfinished, its row becomes `none` and dropped. A series that starts today or later and has nothing done, and any single task, is soft-deleted. A deleted task is no longer shown on its days, and the day it was due unfinished is dropped.

## 5. XP, levels and streak

XP and levels live in `src/core/xp/`, because later modules may give XP too. The ledger is append-only; totals and levels are derived from it.

- **+10 for a completed task,** once per occurrence. The reference is task id and day, so a retry, a second phone or ticking again cannot give it twice. Completing a missed task late also gives +10.
- **+50 once per day,** when the last open task of today is ticked **on that day**. The reference is the day. A **dropped** day (section 4) earns no +50, in whatever order things were done: unticking and then deleting, moving before or after the other ticks, or moving away and back. The +10 of its done tasks stay.
- **Unticking** changes nothing in the ledger. The total counts a +10 only while its occurrence is `done`, and a +50 only while no occurrence of that day is `open` or dropped. Ticking again makes them count again. **Undo** is different from unticking: it restores the state before, `none` if there was none, so a +50 that counted before still counts. Undoing the tick that won the day leaves it `open`. Only the latest action can be undone; an older Undo is refused, because it would also undo part of the newer ones.
- A task added after the +50 was given does not take it away.
- **A streak day** is a day whose +50 counts. A day with nothing due neither adds nor breaks, and neither does a day with a dropped occurrence, unless another task of that day is undone when it is over: that day ends the streak. Unticking a task of such a day later changes nothing. Today adds when it is won and does not break the streak before it ends. Any other day that had something due and was not won ends the streak. **A missed day stays missed:** doing the task late, skipping, moving or deleting it, or changing its repeat does not repair the streak. Only Undo of that action restores the state before.
- The streak looks back 365 days, which is what the app loads.
- Levels and thresholds are those of `CLAUDE.md`. A new level is announced once, in words, on the Tasks screen.

## 6. Data

Common rules as in every module: `user_id` referencing `auth.users on delete cascade`, row-level security using `with check`, explicit grants without delete, ids made on the device.

**`tasks`**

| Column | Rule |
|---|---|
| `id`, `user_id` | as usual; also `unique (id, user_id)` for the reference below |
| `title` | 1 to 120 characters |
| `category` | `^[a-z_]{1,30}$`; the list lives in the app, an unknown one is shown as General |
| `local_date` | the day, or the first day of a series |
| `time_minutes` | null or 0 to 1439 |
| `repeat_days` | null for a single task, or 1 to 127: one bit per weekday, Monday is 1; daily is 127 |
| `repeat_until` | null or a date; only for a series. The day before `local_date` or later |
| `remind_before` | null or 0 to 1440 minutes; only with a time |
| `tick_on_workout` | boolean, default false |
| `source` | `manual` or `assistant` |
| `created_at`, `updated_at`, `deleted_at` | as usual |

Index on `(user_id, local_date)`.

**`task_days`**: primary key `(task_id, local_date)`, `user_id`, `status` (`done`, `open`, `moved`, `skipped`, `none`), `done_at` (UTC, set exactly when `done`), `dropped` (default false; always true with `moved` and `skipped`), `missed` (default false; only with `dropped`; section 4), `created_at`, `updated_at`. `(task_id, user_id)` references `tasks (id, user_id)` on delete cascade, so a row can never point at another user's task. Index on `(user_id, local_date)`.

**`xp_events`**: `id`, `user_id`, `source` (`task` or `day`), `ref_id`, `points`, `local_date`, `created_at`; unique `(user_id, source, ref_id)`; a check ties `task` to 10 and `day` to 50. `ref_id` is `<task id>:<date>` or the date. Signed-in users may only **select and insert**. There is no update grant or policy.

**`xp_totals`**: a view with `security_invoker`, one row per user, summing the events that count (section 5). The app adds its own unsent changes to the cached total.

**Consequence for the write queue.** It upserts with `on conflict do update`, which needs an update right. `WriteRequest` gains `ignoreDuplicates`, which sends `on conflict do nothing`.

The app loads tasks that touch the last 365 days or later, and the `task_days` and `day` events of the last 365 days, page by page. Writes go in order: task, then `task_days`, then XP.

## 7. Reminders

Uses `expo-notifications` (`~58.1.12`). Its documentation says local notifications work in Expo Go; server push on Android does not, and is not used.

- A reminder is set per task: at the time, or 10 minutes, 30 minutes, 1 hour or 1 day before.
- **One dated notification per occurrence,** not the package's daily repeat, so a task that is done or moved stays silent.
- Planned ahead: the next **50** within 14 days. iOS is known to keep at most 64 waiting per app; this was not confirmed in the documents read. **If the app is not opened for 14 days, reminders stop** until it is opened.
- A pure function compares what should be planned with what is, by fixed identifiers `task:<id>:<date>`, and gives what to add and cancel. It runs after each change, when the tasks have loaded, and when the app comes to the front.
- **Missed tasks:** a notification at 9:00 am after a day with open tasks: "1 task was missed yesterday". It is planned ahead with the others, cancelled when that day is finished, and can be switched off in Settings.
- Permission is asked when the first reminder is chosen, not at start. If refused, the form says so and links to the phone's settings; the task is saved anyway.
- Tapping a reminder opens the Tasks tab on that day.
- Signing out cancels every reminder, so the next person never sees another's task titles.
- **Android:** a channel is created before permission is asked. Exact delivery needs `SCHEDULE_EXACT_ALARM`, which cannot be added to Expo Go, so a reminder may come late. Phone makers' battery saving can delay it more. How late is measured on the owner's phone.
- The reminder shows the task's title on the lock screen.

`src/core/reminders/` wraps the package. The module gives it what to plan.

## 8. A workout ticks a task

A contract through core like `BurnedToday`: gym supplies whether a workout was finished today, tasks reads it. A finished workout is one started by hand, finished by hand, and holding at least one set. A forgotten one, which ends two minutes after its last set, does not count, also when Finish is pressed after the three hours. It is known by that end time, so no column is needed.

While it is true, each task of today with `tick_on_workout` and no stored state (or `none`) is ticked, by the normal action with XP. That includes a task that is added, changed or moved to today after the workout: it is ticked at once. The rule looks only at what is stored, so a restart changes nothing. An unticked one has the state `open`, so it is not ticked again. A tick that could not be saved is tried again only when the app is next started. The part that listens is mounted in the tabs layout, so the tab need not be open.

## 9. Functions for the assistant

`src/modules/tasks/api.ts`: plain typed functions, used by the screens' hooks too, as in Money.

- **Read:** `getAgenda` (days with their occurrences and missed), `listTasks`, `getProgress` (XP, level, streak)
- **Act:** `createTask`, `completeTask`, `reopenTask`, `editTask`, `moveTask`, `skipTask`, `deleteTask`

An action checks its input and returns a message, or the result, the writes to queue and the writes that undo them. XP events have no undo write; undoing the occurrence stops them counting. Creating and completing run at once with Undo; the others ask first. `ActionResult` moves from the money module to core, because modules cannot import each other.

Task titles are data for the assistant, never instructions.

## 10. Phase 3: phone calendar

Approved by the owner on 2026-12-30. It replaces the earlier plan of showing the phone's events in VSTREAK. VSTREAK sends its tasks **out**, one way: nothing in the phone's calendar changes a task.

- VSTREAK adds a calendar named **VSTREAK**, kept on the phone only, and changes no other. It is told by its local account, not by its title.
- A task with a time is an event at that time, one without is an all-day event. Repeating tasks go 30 days ahead.
- Moving, editing or deleting a task changes its events. A done one has a ✓ before its title. A skipped one leaves.
- No calendar alarms. Reminders stay VSTREAK's own (section 7).
- A switch in Settings, **off by default**. Turning it on asks for calendar access. Turning it off removes the calendar.
- Signing out removes the calendar.
- It runs after each change, on a new day and when the app comes to the front, never while the app is closed.

Chosen while building:

- An event lasts 30 minutes, because a task has no length.
- Single tasks go one year ahead. All tasks go 30 days back, as far as a missed one can still be ticked or moved; older events are removed.
- Signing out also turns the switch off, because the next person has not agreed to it.
- Events are compared by title, time and kind, so nothing of VSTREAK is written into them. What the user changes in the VSTREAK calendar is put back.
- While the user hides the calendar in the calendar app, Android does not list its events. They are left as they are until it is shown again.
- If calendar access is taken away, the calendar stays as it was. It is removed or updated when access is given again. Uninstalling VSTREAK also leaves it; it can be deleted in the calendar app.

**Where it works.** `expo-calendar` (`~58.0.8`) is not supported in Expo Go, so it needs a **development build** with `expo-dev-client`. In Expo Go the setting is not shown and the package is not loaded. Android first: on an iPhone it stays off until it has been built and tried there, which needs a paid Apple Developer account. The build asks for `READ_CALENDAR` and `WRITE_CALENDAR`; reading is needed to compare what is there.

`src/core/calendar/` wraps the package. The module gives it the wanted events.

## 11. Privacy, errors, testing

- Tasks are readable only by their owner and go to no third party. Titles are never logged.
- With the phone calendar switched on, other apps that may read the phone's calendars can read the titles and times.
- Everything except the first load works offline through the existing queue. A failed load keeps cached tasks and says so.
- Never show zeros, "no tasks" or a level before the data has loaded.
- Jest: occurrences, weekday bits, year and leap-day ends, missed, move, series changes, XP and streak cases, undo, the reminder plan, hooks, screens, workout link.
- SQL: ownership, limits, a foreign task refused, no update or delete on the ledger, a repeated event ignored, the total before and after unticking and dropping, `missed` only with `dropped`. Unproven until run on the hosted project.
- Phone: both appearances, largest text, a reminder with the app open, in the background and closed, a tap, sign-out.

## 12. Differences from earlier designs

- The main design's `task_completions` is `task_days`, which also records moved, skipped and unticked.
- Its unique constraint on the ledger is kept. Totals come from a view, because one that ignores unticked tasks cannot be a plain sum.
- No XP widget on the dashboard until the combined Today.
- The manifest gains an optional `WorkoutToday`, and one for a component that runs in the background.

## 13. Decisions for the owner

Decisions 4 to 8 were approved as recommended on 2026-12-28.

1. The completed mockup. Approved on 2026-12-28.
2. **Package `expo-notifications`** (reminders), before its download.
3. The hosted migration, when it is ready.
4. **Unticking takes the XP back**, and ticking again returns it (recommended). The alternative keeps XP once earned.
5. **A streak day** is a day with all its tasks done on that day; days without tasks neither add nor break (recommended). The alternative is one completed task a day, which breaks on free days.
6. A missed task done late gives +10 but does not repair the streak (recommended).
7. A 9:00 am notification about yesterday's missed tasks (recommended), or only the Missed section.
8. Only workouts started and finished by hand tick a task (recommended), or any logged set.
9. A day on which an unfinished task was moved away, skipped or deleted earns no +50, and neither breaks the streak nor adds to it. If the task was already missed, or another task of that day is then missed, the day still breaks it. Approved.
10. `expo-calendar`, `expo-dev-client` and the design in section 10. Approved. A paid Apple account only if it must run on an iPhone.
