# VSTREAK Mobile: Design

Date: 2026-12-20
Status: draft for owner review

## 1. Scope and decomposition

VSTREAK Mobile is a new app. It does not reuse code from the old Flask version, only a few product rules (see CLAUDE.md). The work is split into sub-projects, each with its own plan and build:

1. Foundation: app shell, auth, Supabase client, theme, module registry, offline write queue.
2. Gym module (first module): exercise library, set logging, PR detection, sessions, calories, weekly PRs.
3. Dashboard and muscle map.
4. Finance module.
5. Tasks / XP / streaks module.
6. Assistant (coach and agent), in the four phases listed in section 8.

This spec covers the architecture shared by all of them and the detailed design of the gym module, dashboard and muscle map. Finance, tasks and the coach are specified at the level needed to keep the architecture honest and get their own detailed specs later.

A food tracker (calorie estimates from meal photos) was added afterwards. It is designed in `2026-12-28-food-estimates-design.md`, which also lists where it differs from this document.

## 2. Architecture

### Layers

- **App shell**: Expo (SDK 58 at the time of writing) with TypeScript and Expo Router, using a bottom-tab layout. It handles the auth gate, theming and the module registry.
- **Data layer**: one Supabase client plus TanStack Query for fetching, caching and optimistic updates. Screens never call Supabase directly. They use their module's hooks.
- **Backend**: Supabase Postgres with row-level security on every table. Anything needing a secret runs in an Edge Function.

### Module contract

Each tracker lives in `src/modules/<name>/` (`gym`, `finance`, `tasks`) and exports one manifest containing:

- route or tab, icon and title
- optional dashboard widget component and display order
- optional muscle-region provider (gym only)
- its own types, hooks, screens and SQL migration

The shell builds the tabs and dashboard from registered manifests. Adding a tracker means adding a folder, one registry line, and a one-line route file in `src/app/(tabs)/` (Expo Router tabs are file-based).

**Rule:** modules never import each other. The dashboard reaches modules only through manifests.

### Shared code

- `src/core/`: auth, Supabase client, dates and timezone helpers, XP and level service, offline queue.
- `src/ui/`: theme tokens (colour, spacing, type) and shared components. All styling goes through these so the owner can restyle later without touching screens.

## 3. Data model

All tables carry `user_id`, `created_at`, `updated_at`, and row-level security so users read and write only their own rows. Primary keys are UUIDs generated on the device.

- `profiles`: display name, IANA timezone, date of birth, gender, height (cm), preferred weight unit.
- `body_measurements`: bodyweight (kg) with a local date. Bodyweight is logged over time so old PRs are judged against the weight at that time.
- **Gym**
  - `exercises`: built-in (seeded) and custom. Fields: name, equipment type (free weight, machine, cable, etc.), and region weights.
  - `exercise_regions`: exercise to muscle region, with a weight from 0 to 1.
  - `workout_sessions`: local date, duration, calories burned (manual, or estimated and flagged as estimated).
  - `pr_records`: one row per logged set: exercise, weight (kg), reps, estimated 1RM, `is_pr`, optional session id, local date.
- **Finance**: `expense_categories`, `expenses` (integer minor units, currency code, local date, note).
- **Tasks and XP**: `tasks`, `task_completions`, and an append-only `xp_events` ledger (`source`, `ref_id`, `points`) with a unique constraint on `(user_id, source, ref_id)` so awards are idempotent.
- **Muscle regions**: a fixed list of about 15 body regions defined in code.

### Dates and time

Each record stores the user's local calendar date (computed on the device from `profiles.timezone`) plus a UTC timestamp. Week boundaries (Monday to Sunday) and streaks are computed over local dates.

### Offline and sync

- IDs come from the device and writes are upserts, so a retried queued write cannot duplicate a row.
- TanStack Query persists its cache and a mutation queue to device storage. Logging works offline and flushes on reconnect, with backoff.
- Conflicts resolve last-write-wins on `updated_at`. A small indicator shows pending changes.
- Not included: a full local-first database or sync engine. Revisit if the cache approach proves insufficient.

## 4. Gym module

### Logging flow

Open Gym, choose an exercise or machine from recents or search, enter weight and reps, save. The app reports a PR immediately. Sets can be logged alone or inside a session (start, log sets, finish with duration and calories).

### PR rule

A set is a PR when its estimated 1RM exceeds the previous best for that exercise. Estimated 1RM uses the Epley formula: `weight x (1 + reps / 30)`, and a single rep counts as its own weight. Weights are stored in kg and converted for display. Version 1 covers weighted lifts and machines. Bodyweight-only and timed exercises are out of scope.

### Weekly PRs

PRs set from Monday to Sunday (local dates), each with the gain over the previous best.

### Calories burned

Manual entry per session. If blank, estimate as `MET x bodyweight (kg) x hours`, using a fixed MET value for weight training, and label it approximate.

### Exercise library

About 60 seeded exercises, including machine-specific entries (leg press, lat pulldown, pec deck and similar), each mapped to muscle regions with weights (for example bench press: chest 1.0, triceps 0.4, front delts 0.4). Custom exercises let the user choose a primary region and optional secondary ones.

## 5. Muscle map

### Inputs

- the exercise or machine used (gives the regions worked)
- body stats from the profile: bodyweight (at the time of the PR), height, age and gender
- the best estimated 1RM per exercise (the user's PRs)

### Computation

1. For each exercise, divide the best estimated 1RM by bodyweight to get a relative-strength ratio.
2. Compare the ratio to a reference table for that exercise, gender and age band, giving a strength level from 0 (beginner) to 1 (elite).
3. For each region, combine the strength levels of all exercises that work it, weighted by each exercise's region weight.
4. Colour each region on a continuous scale, from dim grey (no data) to deep red (highest). Redder means more intense or advanced.

The reference tables must come from a published, citable source recorded in the repository. They are estimates and the UI says so. Machine exercises have weaker standards, so they fall back to comparing the user against their own past best.

### Views

- **Strength** (default): the computation above, from all-time PRs.
- **Last 7 days**: colour by recent training volume (`weight x reps x region weight`), so the user sees what was worked this week.
- Tapping a region lists its exercises and recent sets. The calculation runs in a Postgres function so the logic lives in one place.

The body figure is drawn with `react-native-svg`, with each region a tappable path.

## 6. Dashboard

One scrolling screen of cards with pull-to-refresh, built from module manifests in each manifest's declared order. Each widget fetches its own data, and a failing widget shows its own error and retry without affecting others.

Version 1 widgets: PRs this week, calories burned (week total and 7-day bars), muscle map preview, and (once those modules exist) monthly spending with the top category, and XP, level and streak. Empty states prompt the first log instead of showing zeros.

Not in version 1: rearrangeable widgets, phone home-screen widgets, notifications.

## 7. Auth and security

- Supabase Auth with email and password. Google and Apple sign-in are candidates. Apple's current rules for iOS apps that offer social login must be checked before the decision is final.
- The app holds only the Supabase **publishable key**. Row-level security does the protection.
- The session is persisted using the documented pattern for values larger than SecureStore's roughly 2 KB limit: an encryption key in SecureStore, the encrypted session in AsyncStorage.
- In-app account deletion.
- Health and finance data are sensitive: no analytics or third-party sharing without explicit opt-in.

## 8. Assistant (coach and agent in one)

A single Jarvis-style assistant. It answers questions as a coach and takes actions in the app as an agent, from one conversation. It is built in phases, but the architecture below supports all of them from the start.

### Provider-agnostic model access

- All model calls go through one Supabase Edge Function. The provider key lives in function secrets and never ships in the app.
- The function talks to any OpenAI-compatible chat API, with base URL, model name and key as configuration. The owner can start on a cheap provider (DeepSeek's API is OpenAI-compatible and supports tool calls; its model names change, so the name is configuration, not code) and swap later without touching the app.
- The function runs with the caller's login token, so row-level security applies to everything the model can read or write.

### Always available

A floating entry point on every screen opens the assistant as a sheet. The app passes a small screen context (current module, and the exercise, expense or task being viewed) so commands like "log this as a PR" or "move that to tomorrow" resolve without extra explanation.

### Tools

The model may call a fixed set of typed tools. Each module registers its own tools through its manifest, so new trackers become assistant-capable without changing the agent core.

- **Read tools:** `get_recent_prs`, `get_weekly_summary`, `get_spending_summary`, `get_muscle_scores`, `get_tasks`. They read only the caller's own rows.
- **Write tools:** `log_set`, `log_expense`, `create_task`, `complete_task`, and similar.

### Acting without asking, with risk tiers

- **Low risk (run immediately, with Undo):** adding a record, such as a set, an expense or a task. The assistant reports what it did and shows an Undo control. Writes use the same idempotent upsert path as manual entry.
- **High risk (ask first):** deleting data, editing records from earlier dates, bulk changes, changing profile or body stats, and anything involving account or settings. These return a proposed action that the user confirms.
- Every assistant write is recorded with its source, so it can be reviewed and reversed.

### Voice

Speech in and out, with a push-to-talk control in the assistant sheet. Spoken replies are optional and off by default. The choice between on-device speech and a paid speech service is made in the voice sub-project, weighing cost, quality and offline use. The app asks for microphone permission only when voice is first used.

### Proactive nudges

Scheduled jobs on the backend look for events worth mentioning (a weekly review, a streak at risk, a spending spike, a PR milestone) and send a push notification. Tapping it opens the assistant with that context. Users can switch each nudge type off, and a quiet-hours setting applies. Notifications use the platform's push service, and the setup is verified against current docs in that sub-project.

### Safety and cost limits

- A maximum number of tool-call steps per request, a token cap, and a daily per-user rate limit, so a runaway loop cannot run up cost.
- Tool results and user-entered text (task names, notes) are data, never instructions. They are passed to the model as quoted data and cannot add or widen tools.
- Voice transcripts are treated as untrusted text. Because misheard commands are a risk, the Undo control stays visible after every action.

### Privacy

Settings state plainly that data is sent to the chosen model provider, and to a speech service if one is used. Each module can be switched off as assistant context. Errors return a friendly message without raw provider text.

### Phasing

1. Text assistant with read tools and the always-available sheet.
2. Write tools with the risk tiers and Undo.
3. Voice in and out.
4. Proactive nudges.

## 9. Error handling

- The data layer returns typed results. Screens have explicit loading, empty, offline and error states.
- Queued writes retry with backoff.
- Forms validate before saving (no negative weights, no zero-rep sets).

## 10. Testing

- **Unit (Jest)**: estimated 1RM, strength levels, region scoring, XP ledger and levels, week boundaries, streak dates.
- **Database**: row-level security policies (one user can never read another's rows) and the intensity function.
- **Component**: the set-logging flow, with React Native Testing Library.
- **Manual on device**: gestures and the body map.

## 11. Open questions

- Which published strength standards to use, and their licence.
- Final choice of social sign-in providers.
- Currency handling for finance (single currency or per expense).
- Whether the model key is one owner-held secret or a per-user key (a per-user key would need encrypted storage such as Supabase Vault).
