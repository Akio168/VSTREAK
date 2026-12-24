# VSTREAK Mobile: Gym Plan B Design

Date: 2026-12-21
Status: B1 and B2 implemented
Builds on: `2026-12-21-gym-module-design.md` (the gym design) and the gym core (Plan A) as merged to `main`. Where this document differs from sections 2, 4, 5 and 6 of the gym design for the Plan B features, this document wins. The differences are listed in section 11.

## 1. Scope and decomposition

Plan B adds the gym features that the gym design deferred: custom exercises, body stats with bodyweight history, calories, workout mode, and progress charts. It is built in two plans from this one spec.

**Plan B1: the working features**
- The core `body_measurements` table and migration.
- The shared body stats screen and profile editing.
- Custom exercises (create, edit, archive).
- Calories, derived from duration and bodyweight, with a manual override.
- Workout mode: start, resume, finish, discard, automatic close of forgotten workouts, and the workout summary screen.

**Plan B2: the charts**
- Two small chart components (line and bar) in `src/ui/`, drawn with `react-native-svg`.
- Estimated 1RM per exercise, weekly training volume, weekly calories, and bodyweight over time.
- A Progress screen.

**Not in Plan B**
- A rest timer between sets, and workout templates (a saved list of exercises to start a workout from).
- Health-app calorie sync (a later sub-project; the data model leaves room).
- The muscle map and its strength standards, and dashboard widgets (sub-project 3).
- A feet-and-inches height input (height is entered in centimetres).
- The assistant's gym tools.

## 2. Data model

### `body_measurements` (a core table, shared by every module)

| column | notes |
|---|---|
| `id` uuid pk | generated on the device |
| `user_id` uuid not null | references `auth.users` on delete cascade |
| `measured_at` timestamptz not null | when the weight was taken |
| `local_date` date not null | the date of `measured_at` in the profile time zone |
| `weight_kg` numeric(5,2) not null | check `weight_kg >= 20 and weight_kg <= 500` |
| `created_at`, `updated_at`, `deleted_at` | `updated_at` set by the shared `set_updated_at()` trigger |

Row-level security as for every per-user table: select, insert and update restricted to the owner, with the insert and update policies using `with check (user_id = (select auth.uid()))`. No delete policy: deleting is a soft delete. Index on `(user_id, local_date desc)`. The migration is `supabase/migrations/20261223000000_body_measurements.sql`.

Several entries per day are allowed. The bodyweight for a date is the latest non-deleted entry whose `local_date` is on or before that date (ties broken by `measured_at`). With no such entry the bodyweight is unknown.

The table lives in the app core (`src/core/body/`), not in the gym module, because calories, the muscle map and the assistant all read it. Modules may import from `src/core`.

### Profile fields

Height (`height_cm`), date of birth, gender and `weight_unit` already exist on `profiles`. The shared screen edits them through the offline write queue as upserts of `{ id, ...changedFields }` on `profiles` (the row always exists, created by the signup trigger, so only the provided columns change).

### Custom exercises: no new tables

`exercises` already holds owned rows (`user_id` set, `slug` null) and `exercise_regions` already has `deleted_at`.
- **Create:** write the exercise row, then its region rows, in that order. The queue's single serial scope preserves the order, and the region policies require the exercise to exist and be owned by the user. The exercise row includes `user_id` explicitly. Region rows have no `user_id` (they inherit ownership through the exercise); this is the one documented exception to the explicit-owner rule.
- **Regions:** exactly one main region with weight 1.0, plus any number of helpers at light 0.3, medium 0.5 or strong 0.7.
- **Edit:** the exercise row is upserted. For regions, rows removed by the user are upserted with `deleted_at` set (including their weight, since NOT NULL columns are always sent), and kept or added rows are upserted with their weight and `deleted_at: null`. Reads of regions filter `deleted_at is null`. Region rows are written with the conflict key `exercise_id,region`, because that table has no `id` column; the write queue accepts an optional conflict key for this.
- **Archive:** soft-deletes the exercise. It disappears from the exercise picker but its name still shows in history, on the workout summary and on its own page. Existing sets keep referencing it.
- Built-in exercises can never be edited or archived by the client (the policies already forbid it).

### Sessions and calories

No schema change. `workout_sessions` keeps `calories_kcal`, `calories_source` and the pairing check (both null or both set).

## 3. Calories

**The estimate is derived, not stored.** The app computes it whenever it displays a session: `kcal = MET * bodyweight_kg * hours`.
- **MET:** one constant, 3.5, the official value for general resistance (weight) training, "multiple exercises, 8-15 reps at varied resistance" (code 02054), from the 2024 Adult Compendium of Physical Activities (https://pacompendium.com/conditioning-exercise/, checked while writing this spec). The same page lists 6.0 for vigorous free-weight lifting (code 02050) and 5.0 for squats and deadlifts at slow or explosive effort (code 02052); neither is used in version 1. The page marks some of its values as estimated by colour, and the plain-text copy did not show whether these three are marked; the value is treated as approximate everywhere it is shown.
- **Bodyweight:** the bodyweight on the session's `local_date` (section 2). With none on file, the app shows "Add your bodyweight to see calories" with a link to the body stats screen, instead of a number.
- **Duration:** an auto session lasts from its first set to its last set plus 2 minutes (a single set counts as 2 minutes). A finished manual session lasts end minus start. An open manual session lasts now minus start.
- **Stored values:** only a number the user types is stored, with `calories_source = 'manual'`. "Use estimate" clears the override by writing both columns back to null. Later health-app sync will store `'health'`. The value `'estimate'` stays permitted by the schema but is not written.
- **Display:** rounded to the nearest whole kcal and labelled approximate. A manual value is shown without that label.
- **Why derived:** no write on every set, no backfill when the first bodyweight is logged, and the weekly calories chart is a plain calculation over sessions.

## 4. Workout mode

**Lifecycle**
- **Start.** "Start workout" on Gym home creates a `manual` session with `started_at` now and no `ended_at`. It is always a new session, even if an auto session is open (that one simply stops being joined). While a manual session is open, the button reads "Resume workout" and an active-workout card is shown on Gym home and at the top of the log screen.
- **Timer.** The card shows elapsed time computed from `started_at` every second (an interval hook that runs only while the screen is focused), so backgrounding the app cannot throw it off.
- **Logging.** Unchanged. Session picking already joins an open manual session while its last activity is under 3 hours old.
- **Finish.** Sets `ended_at` to now and opens the summary. If the workout has no sets, Finish offers "Discard" and soft-deletes the session.
- **Forgotten Finish.** An open manual session with no activity for 3 hours is closed at its last set plus 2 minutes, or soft-deleted if it has no sets. A pure function `staleWorkouts(sessions, sets, now)` returns the sessions to close or discard. Gym home applies the result on open, through the write queue, so it works offline.
- **After Finish.** Later sets create auto sessions again.

**Summary screen** (`/gym/workout/[id]`, also opened from History)
- Duration (as in section 3).
- Total volume: the sum of `weight_kg * reps` over working sets with weight above 0, shown in the user's unit.
- Working sets and warm-up sets, and the number of exercises.
- PRs hit in the workout: the PRs (not first logs) of that session's sets, taken from the PR analysis over the full history.
- Calories: the derived estimate or the manual value. "Edit calories" stores a manual value (0 to 20000 kcal). "Use estimate" clears it.
- The sets grouped by exercise, as in History.

## 5. Body stats screen

A shared screen at the route `/body-stats`, outside the tabs and inside the signed-in stack so that Settings and Gym home can both open it. It has a header "Body stats".
- **Settings** gets a "Body stats" button. **Gym home** gets a "Body stats" link, and the "Add your bodyweight" prompt links to it.
- **Fields:** height in cm, date of birth (typed as `YYYY-MM-DD`), gender (male, female, other), and the kg/lb switch.
- **Bodyweight:** an "Add entry" form (weight in the display unit, stored in kg to 2 decimals) and a list of entries newest first, each with Delete after a confirmation alert (soft delete).
- **Validation:** height 50 to 260 cm; date of birth a real date, not in the future, year 1900 or later; bodyweight 20 to 500 kg after conversion.
- **Saving:** each field saves on its own when edited and confirmed, through the offline queue, with the cached profile updated immediately.
- Changing the unit changes display only, never stored values.

## 6. Custom exercises

- The library gets an "Add custom exercise" button that opens a form (`/gym/exercise/new`).
- **Form:** name (1 to 80 characters, not empty after trimming, not a duplicate of any visible non-archived exercise name, case-insensitive), equipment (free weight, machine, cable, bodyweight, other), kind (weighted or bodyweight), and the region picker: tap a region to cycle none, main, light, medium, strong. Exactly one region must be main. In edit mode the type (weighted or bodyweight) cannot be changed, so existing sets are never reinterpreted.
- A custom exercise's page has **Edit** (the same form, prefilled) and **Archive** (after a confirmation alert).
- The picker, the library and the recents list show only non-archived exercises. History, the workout summary and the exercise page resolve names from all exercises including archived ones.

## 7. Charts (Plan B2)

**Components.** `LineChart` and `BarChart` in `src/ui/charts/`, drawn with `react-native-svg` (added with `npx expo install`, which the muscle map will also use). They take plain series data and theme colours only, label the first, last, lowest and highest values, and take a text alternative that screen readers announce (for example "Estimated 1RM rose from 100 kg to 112 kg over 8 weeks"). Version 1 has no tap interaction. Each chart is given its own empty text, shown instead of the plot: a line chart shows it with fewer than two points (on the exercise page it reads "Log a few more sets to see a trend"), and a bar chart shows it when every value is zero.

**Series.** Pure, tested functions over the data already on the phone:
- **Estimated 1RM per exercise** (exercise page): per training day (`local_date`), the best estimated 1RM among eligible sets (weighted exercise, warm-ups excluded, 12 reps or fewer); the last 24 days that have data. Bodyweight exercises chart the best unweighted reps per day instead.
- **Weekly training volume** (Progress screen): the working-set volume per Monday-to-Sunday week in the profile time zone, the last 12 weeks, zeros shown as zero.
- **Weekly calories** (Progress screen): per week, the sum of the session calories that can be computed (derived or manual), the last 12 weeks. A week with sessions but no bodyweight shows the "Add your bodyweight" note.
- **Bodyweight over time** (body stats screen): the entries of the last 180 days, one point per entry.

The Progress screen is reached from Gym home (`/gym/progress`).

The bodyweight series lives in `src/core/body/series.ts`, because the body stats screen is part of the core.

Empty states as built: the weekly bar charts show their empty text only when every week is zero ("No weighted sets in the last 12 weeks." / "No calories in the last 12 weeks."), and the bodyweight chart's empty text is "Add a few more entries to see a trend". When every week is zero and some workout's calories are unknown for lack of a bodyweight, the calories chart is left out and only the bodyweight note and the Body stats button show.

## 8. Offline and errors

- Every write goes through the foundation write queue with the rules already established: client UUIDs and upserts, explicit `user_id`, every NOT NULL column in every upsert, parent rows before child rows, soft delete instead of delete.
- Before an optimistic cache write on a cache that is loaded, any in-flight fetch for that key is cancelled; a cache that is not loaded is never written (no partial caches).
- Profile edits update the cached profile (`['profile', userId]`) first. Bodyweight entries and the new session writes update their caches the same way.
- Forms validate before saving and show inline messages. Waiting or failed writes show in the existing sync indicator.
- Workout timers and the stale-workout check use only local data and work offline.

## 9. Module wiring and files

```
src/core/body/
  types.ts, bodyweight.ts (bodyweightOn), validation.ts
  series.ts (bodyweight chart series, B2)
  hooks: useBodyMeasurements, useAddBodyweight, useDeleteBodyweight, useUpdateProfile
  BodyStatsScreen.tsx
src/app/body-stats.tsx              route, added to the signed-in group in the root layout
src/modules/gym/
  calories.ts                       derived estimate, duration rules
  workout.ts                        stats, summary, staleWorkouts
  customExercise.ts                 validation, region weights, row builders
  hooks/useWorkout.ts, useCustomExercise.ts
  screens/WorkoutSummary.tsx, ExerciseForm.tsx, Progress.tsx (B2)
  charts.ts                         series functions (B2)
src/ui/charts/LineChart.tsx, BarChart.tsx, ChartFrame.tsx, points.ts, describe.ts (B2)
supabase/migrations/20261223000000_body_measurements.sql
supabase/tests/body_measurements_rls_test.sql
src/app/(tabs)/gym/workout/[id].tsx, exercise/new.tsx, progress.tsx   thin route files
```

The gym module imports nothing from other modules. Shared pieces come from `src/core` and `src/ui`.

## 10. Testing

- **Jest, table-driven:** the calorie derivation (with and without bodyweight, rounding, manual override), the duration rules for auto, open manual and finished manual sessions, the workout summary stats (volume excludes warm-ups and unweighted sets, PRs per session), `staleWorkouts` (boundary at exactly 3 hours, no sets means discard), `bodyweightOn` (latest on or before the date, same-day ties, none), the validators for body stats and custom exercises, the region weight builder, and the chart series functions (day grouping, 24-point cap, 12-week window in the profile time zone, empty and single-point cases).
- **Component tests:** the active-workout card with fake timers, start, resume, finish and discard, the summary screen, the body stats screen (validation messages, add and delete bodyweight, unit switch), the custom exercise form (exactly one main region, duplicate name error), archive hiding an exercise from the picker while history still shows its name, and the chart components rendering their labels and text alternative.
- **Database (pgTAP):** `body_measurements` visible and writable only by its owner, soft delete hidden by queries, the 20 to 500 kg check, an upsert onto another user's row denied, and cascade on account deletion. These run on the owner's machine with Docker.

## 11. Differences from the gym design

- Calorie estimates are derived at display time and never stored; only manual (and later health) values are stored.
- Body stats and the bodyweight table live in the app core and a shared screen, not in the gym module.
- Workout mode has no rest timer and no templates.
- Custom exercises: one main region plus light, medium or strong helpers; archived exercises stay visible in history.
- Charts are drawn with `react-native-svg` and cover four series; a Progress screen is added.

## 12. Open questions

- Whether the compendium marks the three resistance-training MET values as estimates (the plain-text copy could not show it); the value is labelled approximate regardless.
- Whether archived custom exercises should be restorable (a "Restore" action) after real use.
