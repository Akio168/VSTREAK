# VSTREAK

A gamified personal life-tracking app. Log your training, your spending and your daily tasks in one place, earn XP and streaks for staying consistent, and see it all on one dashboard.

VSTREAK started as a Flask web app. It is being rebuilt from scratch as a cross-platform mobile app for iOS and Android.

## Repository layout

| Folder | What it is | Status |
|---|---|---|
| [`vstreak-mobile/`](vstreak-mobile) | The new iOS and Android app | Active development |
| [`old-vstreak/`](old-vstreak) | The original Flask web app | Archived, kept for reference |

## The mobile app

### Planned modules

- **Gym:** log sets per exercise or machine, detect personal records, track calories burned, and see training intensity on an interactive body map.
- **Finance:** log and categorise expenses, with spending summaries.
- **Tasks:** daily tasks with XP, levels, and real consecutive-day streaks.
- **Dashboard:** one screen with a widget from each module, such as PRs of the week.
- **Assistant:** a single AI assistant that coaches and takes actions in the app, with voice and proactive nudges planned.

### Progress

| Piece | Status |
|---|---|
| Foundation: app shell, auth, encrypted session, offline write queue, module registry, dashboard shell | Built. Database tests and the on-device check are still to be run. |
| Gym module | Core, body stats, custom exercises, calories, workout mode and progress charts built. Database tests and the on-device check are still to be run. |
| Dashboard widgets and muscle map | Not started |
| Finance module | Not started |
| Tasks, XP and streaks | Not started |
| Assistant | Not started |

### Tech stack

- **App:** Expo (React Native), TypeScript, Expo Router
- **Backend:** Supabase (Postgres with row-level security, Auth, Edge Functions)
- **Data:** TanStack Query with a persisted offline write queue
- **Tests:** Jest and React Native Testing Library, pgTAP for database policies

### Getting started

You need Node.js (LTS) and, for the database tests, Docker Desktop.

```bash
cd vstreak-mobile
npm install
cp .env.example .env     # add your Supabase project URL and publishable key
npx expo start           # open the app in Expo Go or an emulator
```

Useful scripts, run from `vstreak-mobile`:

- `npm test`: unit and component tests
- `npm run typecheck`: TypeScript check
- `npx supabase start` then `npx supabase test db`: database and row-level security tests

More detail is in the [mobile app README](vstreak-mobile/README.md).

### Documentation

- [Main design](vstreak-mobile/docs/superpowers/specs/2026-12-20-vstreak-mobile-design.md)
- [Gym module design](vstreak-mobile/docs/superpowers/specs/2026-12-21-gym-module-design.md)
- [Foundation implementation plan](vstreak-mobile/docs/superpowers/plans/2026-12-21-foundation.md)

## The original web app

The first version of VSTREAK was a Flask app with SQLite, Chart.js analytics and a Gemini-powered coach. It lives in [`old-vstreak/`](old-vstreak) and is no longer developed. Its [README](old-vstreak/README.md) describes how it worked.

## License

Released under the [MIT License](LICENSE). Copyright (c) 2026 Sakamoto Akio.
