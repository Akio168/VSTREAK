# VSTREAK Mobile

## Project Goal

A cross-platform (iOS and Android) personal life-tracking app. It is a new project. The earlier Flask web app lives in the sibling folder `../old-vstreak` and is an archive. Do not port its code. Only its product rules carry over (see "Carried-over rules").

### Modules (each self-contained)

- **Gym**: log sets per exercise or machine, detect PRs, track weekly PRs and calories burned, and show a body muscle map.
- **Money**: log expenses and income, one monthly budget, spending charts, and prices on meals.
- **Tasks / XP / streaks**: single and repeating tasks, missed tasks, phone reminders, an XP ledger, levels and day streaks. A finished workout can tick a task.
- **Dashboard**: widgets contributed by each module (PRs of the week, calories burned, muscle map preview, spending, XP and streak).
- **Assistant**: one Jarvis-style assistant that is both coach and agent. Always available from any screen, reads and writes through module-registered tools (low-risk writes run with Undo, risky ones ask first), and later adds voice and proactive nudges.
- More trackers will be added by the owner. Keep every tracker a self-contained module.

## Stack

- Expo (React Native) with TypeScript and Expo Router
- Supabase: Postgres with row-level security, Auth, Edge Functions
- TanStack Query for data fetching, caching and the offline write queue
- `expo-gl` and `three` for the 3D muscle map, with `react-native-svg` for its flat fallback and the charts
- An OpenAI-compatible model API (a cheap provider such as DeepSeek first, swappable), called only from an Edge Function so the key never ships in the app
- Jest for unit tests, SQL tests for row-level security

Verify library APIs against current docs before writing code that uses them.

## Design

The approved design is in `docs/superpowers/specs/`. Read it before changing architecture. Key rules:

- Modules live in `src/modules/<name>/` and export one manifest. Adding a module means its folder, one line in `src/modules/index.ts`, and thin route files under `src/app/(tabs)/<route>/` that re-export its screens (Expo Router tabs are file-based). Modules never import each other. The shell and dashboard talk to modules only through manifests.
- Shared code lives in `src/core/` (auth, Supabase client, theme, dates, XP and level service) and `src/ui/` (theme tokens and shared components).
- Screens stay thin. Calculations live in plain, tested functions.
- Every table has `user_id` and row-level security. The app holds only the publishable key.
- Money is stored as integer minor units. Weights are stored in kg. Records carry the user's local calendar date plus a UTC timestamp.
- Client-generated UUIDs and upserts make queued offline writes idempotent.
- Every per-user table references `auth.users on delete cascade`. Storage objects do not cascade and need their own cleanup.
- Insert and update policies use `with check (user_id = (select auth.uid()))` (profiles use `id`).
- Client upserts always include the owner id explicitly, and `user_id` never defaults to `auth.uid()`, so a queued write cannot be replayed under another user.
- XP is an append-only ledger. Totals and levels are derived, never stored counters.
- Colours come from `useTheme()` or `createStyles()` in `src/ui/theme.ts`.
- Exercise images are never committed; see the README.
- A module's manifest can contribute several dashboard widgets, as an ordered list.
- Only `src/core/reminders/reminders.ts` imports `expo-notifications`.

## Carried-over rules

- XP: +10 per completed task, +50 once per day when the day's last open task is ticked that day. A day an unfinished task was moved, skipped or deleted from earns no +50.
- Levels by XP threshold: 0 Rookie, 100 Grinder, 250 Pro, 500 Veteran, 1000 All-Star, 2000 Legend, 3500 GOAT, 5500 Mythic.
- Task categories: General, Study, Coding, Fitness, Work, Personal.
- Look: iOS-standard styling that follows the system light or dark setting.

## Conventions

- Commits are authored by the repo owner only: no co-author trailers and no tool attribution lines. Markdown files describe the project only, never the tools used to write it.
- Never commit secrets (`.env*`, service keys, API keys).
- Prefer small, focused commits with clear messages.
- Write tests for the pure logic first (estimated 1RM, strength levels, muscle scoring, XP and levels, week and streak dates).
