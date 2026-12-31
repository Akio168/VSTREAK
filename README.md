<div align="center">

# 🔥 VSTREAK

**A gamified life-tracking app for iOS and Android.**
Log your training, your spending and your daily tasks in one place, earn XP and streaks for staying consistent, and see it all on one dashboard. The gym, food, money and task trackers and the dashboard are built, with photo estimates not yet switched on; the assistant is on the way.

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
![Platform](https://img.shields.io/badge/platform-iOS%20%7C%20Android-lightgrey)
![App](https://img.shields.io/badge/app-Expo%20SDK%2058-000020?logo=expo&logoColor=white)
![Language](https://img.shields.io/badge/language-TypeScript-3178C6?logo=typescript&logoColor=white)
![Backend](https://img.shields.io/badge/backend-Supabase-3FCF8E?logo=supabase&logoColor=white)
![Tests](https://img.shields.io/badge/unit%20and%20component%20tests-1634-brightgreen)

[Features](#-features) · [Status](#-status) · [Architecture](#-architecture) · [Getting started](#-getting-started) · [Testing](#-how-it-is-tested) · [Roadmap](#-roadmap) · [License](#-license-and-third-party-notices)

</div>

---

## ✨ Features

| | Feature | What it does |
|---|---|---|
| 🏋️ | **Set logging** | Log weight and reps against **66 built-in exercises** (free weights, machines, cables, bodyweight) or your own, with warm-up sets marked separately. |
| ⏱️ | **Workout mode** | Start and finish a workout, then see duration, volume, sets and records. A forgotten workout is closed for you after three hours without activity. |
| 🏆 | **Personal records** | Detects estimated one-rep max and rep-max records, and lists the ones set this week. |
| 🧍 | **3D muscle map** | A body you can turn on the dashboard, coloured by how much each muscle was trained this week, with a flat map as the fallback. |
| 📊 | **Dashboard** | This week's training days, calories, sets, muscles and records. |
| 🎞️ | **Exercise demos** | Animated start and finish drawings for built-in exercises (images are added locally, see below). |
| 🌗 | **Light and dark** | Follows the phone, or pick Light or Dark in Settings. |
| 📈 | **History and progress** | Past sessions, per-exercise trend charts, weekly training volume and calories. |
| 🔥 | **Calories** | An approximate figure from workout duration and your bodyweight, or your own number. |
| ⚖️ | **Body stats** | Keep a record of your body measurements over time. |
| 📶 | **Works offline** | Changes are queued on the phone and sent when the connection returns. |
| 🍽️ | **Food log** | Log meals by hand with calories, protein, carbs and fat, set daily targets and see them on the dashboard. Estimates from photos are built but not yet switched on. |
| 💰 | **Money** | Log expenses and income by hand, set a monthly budget, see where it went, and add a price to a meal. |
| ✅ | **Tasks** | Plan tasks by week or month, repeat them, deal with missed ones and get reminders on the phone. A finished workout can tick a task. |
| 🎮 | **XP, levels and streaks** | +10 for a completed task and +50 for finishing the day, eight levels and a day streak. |
| 🔐 | **Your data** | Every row is protected by row-level security, the stored session is encrypted, and you can delete your account from the app. |

VSTREAK started as a Flask web app. It is being rebuilt from scratch as a mobile app; the original is archived in [`old-vstreak/`](old-vstreak).

---

## 📊 Status

| Area | State | Notes |
|---|---|---|
| Foundation: auth, encrypted session, offline write queue, module registry | ✅ built | runs on iPhone and Android through Expo Go |
| Gym module, exercise demos, light and dark appearance | 🟡 built | partly checked on an Android phone |
| Dashboard and 3D muscle map | 🟡 built | the 3D body works on an Android phone; not tried on iPhone |
| Food tracking and calorie estimates from photos | 🟡 built | typed meals, targets and screens are built but not checked on a phone; the estimate function is not deployed and its quality is untested |
| Database tests | 🟡 partly run | the food and grant tests pass on the hosted project; the older ones have not been run |
| Money | 🟡 built | the final phone check is still open |
| Tasks, XP, streaks and reminders | 🟡 built | partly checked on an Android phone; reminders have not been tried on iPhone |
| Assistant | ⬜ not started | |

---

## 🧠 Architecture

### System overview

```mermaid
flowchart TB
    subgraph PHONE["Phone: Expo / React Native"]
        ROUTES["Expo Router screens<br/>src/app"] --> SHELL["Shell and dashboard<br/>src/core"]
        SHELL --> REG["Module registry"]
        REG --> GYM["Gym module<br/>src/modules/gym"]
        REG --> FOOD["Food module<br/>src/modules/food"]
        REG --> MONEY["Money module<br/>src/modules/money"]
        REG --> TASKS["Tasks module<br/>src/modules/tasks"]
        FOOD --> Q
        MONEY --> Q
        TASKS --> Q
        GYM --> Q["TanStack Query<br/>cache and write queue"]
        Q --> STORE[("On-device storage")]
        SHELL --> SEC[("Encrypted session<br/>key in Keychain / Keystore")]
    end

    subgraph SUPA["Supabase"]
        AUTH["Auth"]
        DB[("Postgres<br/>row-level security")]
        FN["Edge Function<br/>delete-account"]
    end

    Q <-->|HTTPS| DB
    SEC <--> AUTH
    SHELL -->|delete account| FN
    FN --> AUTH
```

### Design principles

1. **Modules are self-contained.** Each tracker lives in `src/modules/<name>/` and exports one manifest. Modules never import each other; the shell and dashboard reach them only through the manifest.
2. **Screens stay thin.** Records, calories, weeks and charts are calculated in plain, tested functions.
3. **Offline writes are safe to repeat.** The phone generates ids and every write is an upsert, so a replayed change does not create a duplicate.
4. **The database enforces ownership.** Every table has row-level security, and the app holds only the publishable key.
5. **Derived values are not stored.** Records and calorie estimates are worked out from the logged sets.

<details>
<summary><b>🏆 How records are detected</b></summary>

* Warm-up sets are ignored, and the first log of an exercise sets the baseline without counting as a record.
* **Estimated 1RM** uses the Epley formula, `weight × (1 + reps / 30)`, for weighted sets of up to 12 reps.
* **Rep max:** a set counts when no earlier set matched or beat both its weight and its reps.
</details>

<details>
<summary><b>🔥 How calories are estimated</b></summary>

`3.5 (MET for resistance training) × bodyweight in kg × hours`. It is an approximation, shown only when a bodyweight is recorded. A number you enter yourself always wins.
</details>

---

## 🧰 Tech stack

| Layer | Choice |
|---|---|
| App | Expo SDK 58, React Native, TypeScript, Expo Router |
| Data | TanStack Query with a persisted offline write queue |
| Backend | Supabase: Postgres with row-level security, Auth, Edge Functions |
| Charts and flat muscle map | react-native-svg |
| 3D muscle map | expo-gl and three |
| Tests | Jest and React Native Testing Library; pgTAP for database policies |

---

## 🚀 Getting started

**Requirements:** Node.js (LTS), a Supabase project, and the Expo Go app or an emulator. Docker Desktop is needed only for the database tests.

```bash
git clone https://github.com/Akio168/VSTREAK.git
cd VSTREAK/vstreak-mobile
npm install
cp .env.example .env     # add your Supabase project URL and publishable key
npx expo start --go      # scan the code with your phone, or open an emulator
```

**Exercise demos** are not in the repository. Without them the app builds and shows "No demo". See [the app's README](vstreak-mobile/README.md) for adding your own copy.

**Database.** A new Supabase project needs the migrations and the account-deletion function:

```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push
npx supabase functions deploy delete-account
```

<details>
<summary><b>Using the app</b></summary>

* **Sign up** with an email address, confirm it from the message you receive, then sign in.
* **Gym → Log a set:** pick an exercise, then enter weight and reps. **Start workout** groups sets into a timed session.
* **Body stats:** record your bodyweight to get calorie estimates.
* **Progress and History:** review trends and past sessions.
</details>

---

## 🧪 How it is tested

Run these from `vstreak-mobile`:

```bash
npm test                 # unit and component tests
npm run typecheck        # TypeScript check
npx supabase start       # local database (needs Docker)
npx supabase test db     # row-level security and grant tests
```

<details>
<summary><b>Design documents and plans</b></summary>

* [Main design](vstreak-mobile/docs/superpowers/specs/2026-12-20-vstreak-mobile-design.md)
* [Gym module design](vstreak-mobile/docs/superpowers/specs/2026-12-21-gym-module-design.md)
* [Gym history, workouts and charts](vstreak-mobile/docs/superpowers/specs/2026-12-21-gym-plan-b-design.md)
* [Appearance, dashboard and 3D body](vstreak-mobile/docs/superpowers/specs/2026-12-27-app-redesign-design.md)
* [Food estimates](vstreak-mobile/docs/superpowers/specs/2026-12-28-food-estimates-design.md)
* [Money](vstreak-mobile/docs/superpowers/specs/2026-12-28-money-design.md)
* [Tasks, XP and reminders](vstreak-mobile/docs/superpowers/specs/2026-12-28-tasks-design.md)
* [Implementation plans](vstreak-mobile/docs/superpowers/plans)
</details>

---

## 📁 Repository layout

| Path | Contents |
|---|---|
| `vstreak-mobile/src/app/` | routes only |
| `vstreak-mobile/src/core/` | auth, Supabase client, offline writes, profile, body stats, photos, dates, XP and levels, reminders, module registry, dashboard |
| `vstreak-mobile/src/modules/gym/` | the gym tracker: screens, hooks and calculations |
| `vstreak-mobile/src/modules/food/` | the food tracker: screens, hooks and calculations |
| `vstreak-mobile/src/modules/money/` | the money tracker: screens, hooks and calculations |
| `vstreak-mobile/src/modules/tasks/` | tasks, streaks and what to remind of |
| `vstreak-mobile/src/ui/` | theme, shared components, charts and body maps |
| `vstreak-mobile/supabase/` | migrations, database tests and Edge Functions |
| `vstreak-mobile/docs/` | designs and implementation plans |
| `old-vstreak/` | the original Flask web app, archived ([how it worked](old-vstreak/README.md)) |

---

## 🗺️ Roadmap

- [x] Foundation: app shell, auth, offline queue, module registry
- [x] Gym: logging, records, custom exercises, body stats, calories
- [x] Gym: workout mode, history, progress charts
- [ ] Finish checking the app on a phone (Android and iPhone) and run the older database tests
- [x] Dashboard: records of the week, calories, 3D muscle map
- [x] Exercise demonstrations
- [x] Light and dark appearance and a redesigned Gym tab
- [ ] Food: calorie, protein, carb and fat estimates from meal photos
- [x] Money: expenses, income, budget and charts
- [x] Tasks, XP, levels, streaks and reminders
- [ ] Assistant that coaches and takes actions in the app

---

## 🤝 Contributing

Issues and pull requests are welcome. Please keep calculations in plain functions with tests, keep modules independent of each other, and never commit `.env` files or keys.

---

## 📜 License and third-party notices

The **source code of this repository is released under the [MIT License](LICENSE)** © 2026 Sakamoto Akio.

MIT covers this repository's own code. Some material used by the app carries its own terms (this is a summary, not legal advice):

| Component | Licence | Note |
|---|---|---|
| Exercise illustrations: Exercise data by [RepDB (repdb.co)](https://repdb.co) | RepDB free tier, credit required | used for exercise demonstrations; the images are **not** in this repository |
| 3D muscle model, adapted from Z-Anatomy and BodyParts3D | CC BY-SA 4.0 | used for the 3D muscle map; keeps its own licence and [credits](vstreak-mobile/assets/models/CREDITS.md) |

---

## 🙏 Acknowledgements

[Expo](https://expo.dev), [Supabase](https://supabase.com), [TanStack Query](https://tanstack.com/query), [RepDB](https://repdb.co), [Z-Anatomy](https://github.com/Z-Anatomy/Models-of-human-anatomy) and BodyParts3D, © The Database Center for Life Science.

<div align="center">

*VSTREAK is a personal project: built in the open, one module at a time.*

</div>
