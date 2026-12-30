# VSTREAK Mobile

A cross-platform (iOS and Android) personal life-tracking app: gym PRs, finance, tasks with XP and streaks, a dashboard and an assistant. Built with Expo, TypeScript and Supabase.

## Setup

1. Install Node.js LTS and Docker Desktop.
2. `npm install`
3. `cp .env.example .env` and fill in your Supabase project URL and publishable key.
4. `npx expo start --go` and open the app in Expo Go. Without `--go`, Expo looks for the development build.

The phone calendar needs a development build, because Expo Go does not support it. Everything else works in both. For Android, with Android Studio installed, `ANDROID_HOME` and `JAVA_HOME` set, and the phone connected with USB debugging on: `npx expo run:android`. After that, `npx expo start` is enough until a native package or `app.json` changes.

Optional: put the RepDB free-tier stills in `.media/stills/` as `<slug>-start.webp` and `<slug>-peak.webp`, run `npm run import-demos` and restart Expo. Without them the app shows 'No demo yet'. The images may not be committed. A cloud build that follows `.gitignore` leaves them out.

## Food estimates

Meals can always be typed in by hand. Estimates from photos need the `estimate-food` Edge Function deployed and these function secrets. Set them in the Supabase project, never in a file of this repository.

| Secret | |
|---|---|
| `MODEL_API_KEY` | required; without it every estimate fails |
| `MODEL_BASE_URL` | optional, the provider's address |
| `MODEL_NAME` | optional, the model |
| `MODEL_EXTRA_BODY` | optional, request fields only this provider knows |
| `FOOD_DAILY_LIMIT` | optional, estimates per user and day |
| `FOOD_MAX_TOKENS` | optional, the longest answer |

The defaults are listed in the [design](docs/superpowers/specs/2026-12-28-food-estimates-design.md). `npm run food-quality` compares live estimates of your own meals with known values. It reads the photos from the ignored folder `.media/meals/`, and every run sends them to the model provider.

## Scripts

- `npm test`: unit and component tests
- `npm run typecheck`: TypeScript check
- `npm run food-quality`: live check of the photo estimates (see above)
- `npx supabase start`: local Supabase stack (needs Docker)
- `npx supabase test db`: database and row-level security tests

## Structure

- `src/app`: routes only
- `src/core`: auth, Supabase client, offline writes, profile, dates, module registry, dashboard
- `src/ui`: theme tokens and shared components
- `src/modules`: one folder per tracker
- `supabase`: migrations, tests and Edge Functions
- `docs/superpowers`: design spec and implementation plans

## License

MIT. See the [LICENSE](../LICENSE) file at the repository root.
