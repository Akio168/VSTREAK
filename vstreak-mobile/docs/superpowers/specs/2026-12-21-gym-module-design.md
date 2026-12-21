# VSTREAK Mobile: Gym Module Design

Date: 2026-12-21
Status: draft for owner review
Builds on: `2026-12-20-vstreak-mobile-design.md` (the main design) and the foundation (branch `foundation`). Where this document differs from sections 3 to 5 of the main design for the gym core, this document wins. The differences are listed in section 11.

## 1. Scope and decomposition

This spec covers the gym core: the exercise and machine library, set logging, PR detection, workout sessions, calories, weekly PRs, and the body-stats screen. It is built in two plans from this one spec.

**Plan A: the core**
- The module migration: exercises, muscle regions, sessions and sets, with row-level security and the seeded library of built-in exercises.
- The pure logic: estimated 1RM, both PR rules, session grouping.
- The data hooks and the offline write path for gym rows.
- The Gym tab: home, the built-in exercise library, quick-log, history, and the per-exercise page.

**Plan B: the extras**
- Custom exercises.
- Body stats and bodyweight history.
- Calories (estimate and manual).
- Workout mode (live timer, finish, summary, auto-close).
- Progress charts on the exercise page.

**Not in this spec**
- The muscle map computation and the strength standards it needs (sub-project 3, with the dashboard).
- Dashboard widgets (sub-project 3). The gym manifest gains its widget there.
- Health-app calorie sync (a later sub-project). The data model leaves room for it.
- Timed exercises such as planks.
- The assistant's gym tools (the assistant sub-project).

## 2. Data model

All tables follow the foundation rules: row-level security on, `created_at` and `updated_at` (set by the shared `set_updated_at()` trigger), UUID primary keys generated on the device, and `on delete cascade` from `auth.users` for per-user rows. Client upserts always include `user_id` explicitly. `user_id` never defaults to `auth.uid()`.

**Soft delete.** The offline write queue only performs upserts, so deleting is an upsert that sets `deleted_at`. All reads filter on `deleted_at is null`. Hard deletion happens only when the account is deleted (cascade).

### Muscle regions

A fixed list of 16 region ids, defined once in code (`src/modules/gym/regions.ts`) and mirrored by a check constraint in the migration: `chest`, `front_delts`, `side_delts`, `rear_delts`, `biceps`, `triceps`, `forearms`, `upper_back`, `lats`, `lower_back`, `abs`, `obliques`, `glutes`, `quads`, `hamstrings`, `calves`. A test asserts the code list and the constraint list are identical.

### `exercises`

| column | notes |
|---|---|
| `id` uuid pk | built-ins use ids derived from their slug (`md5('vstreak:exercise:' || slug)::uuid`) so they are stable across environments |
| `user_id` uuid null | null means built-in. References `auth.users` on delete cascade |
| `slug` text null | stable key for built-ins, unique where not null. A check requires a slug exactly when `user_id` is null |
| `name` text not null | |
| `equipment` text not null | `free_weight`, `machine`, `cable`, `bodyweight` or `other` |
| `kind` text not null | `weighted` or `bodyweight` |
| `deleted_at` timestamptz null | |

Policies: select where `user_id is null or user_id = (select auth.uid())`; insert and update with check `user_id = (select auth.uid())`. Built-in rows therefore cannot be written by any signed-in user. This table is the one exception to "every row has an owner": built-ins are shared and read-only.

### `exercise_regions`

`exercise_id` (references `exercises` on delete cascade), `region`, `weight` numeric(3,2) with check `weight > 0 and weight <= 1`, `deleted_at`, primary key `(exercise_id, region)`. The weight says how much the exercise works that region: the main mover is 1.0 and helpers use 0.2 to 0.5 in steps of 0.1. Select is allowed when the exercise is visible to the user. Insert and update are allowed only when the exercise is owned by the user. The muscle map reads this table later.

### `workout_sessions`

`id`, `user_id`, `local_date` date, `started_at` timestamptz, `ended_at` timestamptz null, `mode` (`auto` or `manual`), `calories_kcal` numeric null (>= 0), `calories_source` null or one of `estimate`, `manual`, `health`, `deleted_at`. Owner-only policies. `local_date` is the date of `started_at` in the user's time zone.

### `gym_sets`

| column | notes |
|---|---|
| `id`, `user_id` | |
| `session_id` uuid not null | references `workout_sessions` on delete cascade |
| `exercise_id` uuid not null | references `exercises` |
| `weight_kg` numeric(7,3) null | check `weight_kg >= 0 and weight_kg <= 1000`. Null only for bodyweight exercises with no added weight |
| `reps` int not null | check `reps between 1 and 100` |
| `is_warmup` boolean not null default false | warm-ups never count as PRs |
| `performed_at` timestamptz not null | |
| `local_date` date not null | date of `performed_at` in the user's time zone |
| `deleted_at` | |

Policies: owner-only. The insert and update checks also require that the referenced session belongs to the same user and that the referenced exercise is visible to them, so a set cannot point at someone else's rows. That is why queued writes for a session must replay before its sets, which the foundation's serial write scope guarantees.

Indexes: `gym_sets (user_id, exercise_id, performed_at)` and `(user_id, local_date)`; `workout_sessions (user_id, local_date)`.

The rule that a weighted exercise needs a weight is enforced in the client validation and tests, because a cross-table check constraint is not possible.

### `body_measurements` (Plan B)

`id`, `user_id`, `measured_on` date, `weight_kg` numeric (check 20 to 500), `deleted_at`. Several entries per day are allowed. The latest entry on or before a date is that date's bodyweight.

### Seeded library

A second migration inserts about 60 built-in exercises across free weights, machines, cables and bodyweight movements, with their region weights. Examples: back squat (free weight), leg press (machine), lat pulldown (machine), pec deck (machine), bench press, overhead press, deadlift, barbell row, cable row, pull-up (bodyweight), dip (bodyweight). The inserts are idempotent (`on conflict do nothing`). A database test checks that every built-in exercise has at least one region and exactly one region with weight 1.0.

## 3. PR rules

All logic lives in `src/modules/gym/pr.ts` as pure functions with no I/O, and the whole spec of this section is covered by table-driven tests.

**Eligible sets.** Sets with `is_warmup = false` and `deleted_at is null`. Sets are ordered by `performed_at`, then `created_at`, then `id`. A PR must be strictly better than every earlier set, so ties never count.

**First log.** The first eligible set ever logged for an exercise sets the baseline. It is reported as "first log" and is not counted as a PR, so a new exercise does not produce a PR on day one.

**Estimated 1RM (weighted exercises only).** `e1rm = weight_kg * (1 + reps / 30)` (Epley). One rep is just its weight. The formula is unreliable at high reps, so only sets of 12 reps or fewer are eligible. A set is an e1rm PR when its e1rm exceeds the best e1rm of all earlier eligible sets. The reported gain is the difference from the previous best.

**Rep-max (all exercises).** A set is a rep-max PR when no earlier eligible set has both `weight >= this weight` and `reps >= this reps`. Weight is treated as 0 when it is null. This one rule yields:
- the best weight at a given rep count for weighted lifts;
- most reps for bodyweight exercises with no added weight;
- a first PR at each heavier added load for weighted bodyweight movements (for example 5 reps at +10 kg).

The reported gain is the weight difference against the best earlier set with at least the same reps, or "first at N reps" when there is none.

**Several PRs at once.** One set can be both an e1rm and a rep-max PR. Both are reported.

**Weekly PRs.** The e1rm and rep-max PRs whose set `local_date` falls in the Monday to Sunday week of the viewed date (`weekRange` from the foundation date helpers). The first-log baselines are excluded.

**Recompute.** PRs are never stored. They are recomputed from the set history, so editing or deleting a set can never leave a stale PR. Each exercise's history is processed once per change and memoised.

**Rep-max noise.** Reaching a new rep count for the first time counts as a PR, so a beginner will see many early on. A minimum threshold may be added later if it feels noisy.

## 4. Calories (Plan B)

`kcal = MET * bodyweight_kg * hours`.

- **MET:** a single constant, 3.5, the value for general resistance (weight) training in the 2024 Adult Compendium of Physical Activities (code 02054, "Resistance (weight) training, multiple exercises, 8-15 reps at varied resistance"). The compendium lists 6.0 for vigorous free-weight lifting (code 02050), which is not used in version 1. Before release, confirm both values and descriptions against the official compendium at https://pacompendium.com, because the PDF text consulted while writing this spec was partly garbled.
- **Duration:** for an auto session, last set minus first set plus 2 minutes, so a single set counts as 2 minutes. For a manual session, end minus start. A session splits after a 3-hour gap (see section 5), so no cap is needed.
- **Bodyweight:** the latest `body_measurements` entry on or before the session date. With none, the app shows "Add your bodyweight to see calories" instead of a number, and a manual calorie entry is still allowed.
- **Source:** the session stores `calories_kcal` and `calories_source`. An estimate is recomputed whenever the session's sets change, until the user enters a value, which sets the source to `manual` and stops recomputation. A later health-app sync adds the source `health`.
- The estimate is labelled approximate everywhere it is shown.

## 5. Sessions

- **Quick-log.** Logging a set needs no setup. The set joins the user's most recent non-deleted session if that session's last activity (its latest set, or its start if it has none) is less than 3 hours before the new set and it is either `auto` or an open `manual` session. Otherwise a new `auto` session is created. So a morning and an evening workout become two sessions. The `auto` session's `started_at` is its first set and `ended_at` follows its latest set.
- **Workout mode (Plan B).** "Start workout" creates a `manual` session with `ended_at` null and a live timer. Sets logged while it is open join it. "Finish" sets `ended_at` and opens the summary: duration, total volume, number of sets, PRs hit, and calories.
- **Auto-close.** A `manual` session with no `ended_at` and no set for 3 hours is closed at its last set plus 2 minutes, the next time the app opens or the user logs.
- **Midnight.** A session's `local_date` is the date it started. Each set keeps its own `local_date`, and weekly PRs use the set's date.
- **Duplicates.** Two devices offline on the same day can create two sessions for one date. History groups by date, so this is harmless.

## 6. Screens and flows

All screens sit under the Gym tab and stay thin: hooks supply data, and the pure functions in section 3 supply the logic.

- **Gym home:** today's session (sets so far, elapsed time, estimated calories), "Log a set", "Start workout" (Plan B), recent exercises, and a link to history.
- **Quick-log:** choose an exercise from recents or search. Machines show their equipment type, so "Leg press (machine)" and "Back squat (free weight)" are distinct. Enter weight and reps. The fields default to the last set for that exercise. A warm-up toggle starts off. Bodyweight exercises show reps and an optional "added weight". Saving writes through the offline queue and, if the set is a PR, shows a banner such as "New estimated 1RM: 102.5 kg (+2.5)".
- **History:** sessions listed by date. A session opens to its sets grouped by exercise, where a set can be edited or deleted.
- **Exercise page:** best estimated 1RM, the rep-max table, and recent sets. A progress chart arrives in Plan B.
- **Exercise library:** a searchable list of built-ins now. "Add custom exercise" (name, equipment, kind, muscle regions) arrives in Plan B.
- **Body stats (Plan B):** bodyweight, height, date of birth, gender and the kg/lb setting. A new bodyweight entry is added to the history, not written over the last one.

## 7. Offline and sync

- Everything goes through the foundation write queue: client-generated ids, idempotent upserts, serial replay in a single `writes` scope.
- **Edits and deletes** are upserts of the same row (with `deleted_at` for deletes).
- **History loading.** The hook that loads the user's sets pages through the table in ranges of 1000, because the API returns at most 1000 rows per request by default. The result is cached and persisted for 7 days by the foundation persister. The app holds the whole set history on the device, which is fine for years of training. A server-side view can replace it if the history ever outgrows the device.
- **History not loaded yet.** If the user has never loaded history and is offline, a logged set still saves, and the app shows "PR check pending" until history arrives.
- **Conflicts.** Gym tables use the server-side `updated_at` trigger. Edits from one phone replay in order. Across devices, the last write to arrive wins.
- **Time zone.** `local_date` values come from the profile time zone, which the foundation syncs from the device.

## 8. Module wiring

```
src/modules/gym/
  manifest.ts          id, title, icon, route, tabOrder (widget added in sub-project 3)
  regions.ts           the 16 region ids
  pr.ts                e1rm, PR detection, weekly PRs
  sessions.ts          session grouping and auto-close
  calories.ts          estimate (Plan B)
  units.ts             kg and lb conversion
  hooks/               useExercises, useGymHistory, useLogSet, useSessions ...
  screens/             Home, QuickLog, History, ExerciseDetail, Library, BodyStats (Plan B)
  migrations (in supabase/migrations/): gym schema, gym seed
src/app/(tabs)/gym/    a nested stack: _layout.tsx plus one-line route files that re-export the screens (index, log, library, history, exercise/[id])
src/modules/index.ts     one added line registering the gym manifest
```

The gym module imports nothing from other modules. The shared pieces it uses come from `src/core` and `src/ui`.

## 9. Validation and errors

- Weight greater than 0 and at most 1000 kg for weighted sets. Added weight 0 to 500 kg for bodyweight sets. Reps from 1 to 100.
- Inputs accept decimals. lb entries convert to kg at 3 decimals before saving. Comparisons run in kg on the stored values.
- Forms validate before saving and show inline messages. Waiting or failed writes show in the existing sync indicator. A PR banner failing never blocks the save.

## 10. Testing

- **Jest, table-driven:** e1rm; both PR rules, including ties, warm-ups, the 12-rep cap, first log, edits and deletes recomputing, bodyweight with and without added weight, and several PRs on one set; session grouping (including the 3-hour gap that starts a new session); the 3-hour auto-close of manual sessions; the calorie formula; kg and lb conversion; the region list matching the migration constraint.
- **Component tests:** the quick-log flow writes the expected row (including `user_id` and the session) and shows the right PR banner. History editing recomputes PRs.
- **Database tests (pgTAP):** users see only their own sets and sessions; built-in exercises are readable by everyone and writable by nobody; custom exercises are private; a set cannot reference another user's session; soft-deleted rows are hidden by the queries; every built-in exercise has region mappings with exactly one primary weight of 1.0. These run on the owner's machine with Docker up.

## 11. Differences from the main design

- `pr_records` with a stored `is_pr` flag is replaced by `gym_sets` with PRs derived from history.
- Two PR rules (estimated 1RM and rep-max) instead of one.
- Bodyweight exercises with reps and optional added weight are in scope. Timed exercises are not.
- Soft delete is added to gym rows because the write queue only upserts.
- Both quick-log and workout mode are supported.
- Calories carry a source and have room for health-app sync.

## 12. Open questions

- Confirm the calorie MET values against the official compendium before release.
- Writing the seeded library: the exact list of about 60 exercises and their region weights is drafted in Plan A and reviewed by the owner.
- Strength standards for the muscle map (sub-project 3).
- Whether rep-max PRs need a minimum threshold after real use.
