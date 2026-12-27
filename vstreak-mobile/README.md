# VSTREAK Mobile

A cross-platform (iOS and Android) personal life-tracking app: gym PRs, finance, tasks with XP and streaks, a dashboard and an assistant. Built with Expo, TypeScript and Supabase.

## Setup

1. Install Node.js LTS and Docker Desktop.
2. `npm install`
3. `cp .env.example .env` and fill in your Supabase project URL and publishable key.
4. `npx expo start` and open the app in Expo Go or an emulator.

Optional: put the RepDB free-tier stills in `.media/stills/` as `<slug>-start.webp` and `<slug>-peak.webp`, run `npm run import-demos` and restart Expo. Without them the app shows 'No demo yet'. The images may not be committed. A cloud build that follows `.gitignore` leaves them out.

## Scripts

- `npm test`: unit and component tests
- `npm run typecheck`: TypeScript check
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
