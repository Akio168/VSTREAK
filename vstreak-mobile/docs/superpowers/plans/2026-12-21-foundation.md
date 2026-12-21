# VSTREAK Mobile Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the app foundation: an Expo app shell with email/password auth, a Supabase client with secure session storage, a dark theme with shared UI components, a module registry that drives tabs and the dashboard, and an offline-safe write queue, so the Gym module can be added next as one self-contained folder.

**Architecture:** Expo Router with a root `Stack.Protected` gate (signed-in tabs versus sign-in). All server access goes through one Supabase client. TanStack Query persists its cache and paused mutations to device storage, and writes are idempotent upserts with client-generated UUIDs. Modules register a manifest in a registry, and the shell builds tabs and dashboard widgets from it.

**Tech Stack:** Expo SDK 58 (latest at the time of writing), TypeScript, Expo Router, Supabase (Postgres, Auth, Edge Functions), TanStack Query v5, Jest with `jest-expo` and React Native Testing Library, pgTAP via `supabase test db`.

**Spec:** `docs/superpowers/specs/2026-12-20-vstreak-mobile-design.md` (sections 2, 3, 7, 9, 10). Read it before starting.

## Global Constraints

Every task's requirements implicitly include these, copied from the spec and `CLAUDE.md`:

- Expo (React Native) with TypeScript and Expo Router. Source lives under `src/` (`src/app`, `src/core`, `src/ui`, `src/modules`).
- Modules live in `src/modules/<name>/` and export one manifest. Modules never import each other. The shell and dashboard reach modules only through manifests.
- Screens stay thin. Calculations live in plain, tested functions.
- All styling goes through theme tokens in `src/ui/theme.ts` and the shared components in `src/ui/`. No hard-coded colours or spacing in screens.
- Every table has `user_id` (or is keyed by `auth.users.id`), `created_at`, `updated_at`, row-level security, and `on delete cascade` from `auth.users` so account deletion removes the user's data.
- The app holds only the Supabase **publishable key**. Never ship the service role key.
- Records carry the user's local calendar date plus a UTC timestamp. Weights are stored in kg, money in integer minor units.
- Client-generated UUIDs and upserts make queued offline writes idempotent.
- Commits are authored by the repo owner only: no co-author trailers and no tool attribution lines. Markdown files describe the project only, never the tools used to write it.
- Never commit secrets (`.env*` except `.env.example`, service keys, API keys).
- Verify library APIs against current docs when something here does not behave as written.

## Prerequisites (one-time, by the owner)

- Node.js LTS and npm.
- Docker Desktop running (needed for `supabase start` and `supabase test db`).
- A hosted Supabase project for on-device testing. Note its URL and publishable key. Optional until Task 11.
- Expo Go on a phone, or an Android emulator, for the manual check in Task 11.

All commands run from `C:\Users\linsh\projects\vstreak\vstreak-mobile` in Git Bash unless stated. Commits go to the monorepo, so `git add` paths are relative to that folder and the repo root is one level up.

## Scope

In: Sub-project 1 of the spec (foundation). Out, for later plans: gym, finance, tasks and XP, dashboard widgets, muscle map, assistant, profile-editing UI (needed first by the gym strength map), social sign-in.

Note on the module contract: Expo Router tabs are file-based, so a module adds its folder under `src/modules/`, one line in `src/modules/index.ts`, and a one-line route file in `src/app/(tabs)/`. Task 11 updates `CLAUDE.md` to say so.

## File Structure

```
vstreak-mobile/
  .env.example
  README.md
  app.json, package.json, tsconfig.json          (from the scaffold, edited)
  supabase/
    config.toml                                   (supabase init)
    migrations/20261221000000_profiles.sql
    tests/profiles_rls_test.sql
    functions/delete-account/index.ts
  src/
    app/                                          (Expo Router routes only, thin)
      _layout.tsx                                 root providers + auth gate
      sign-in.tsx
      (tabs)/_layout.tsx                          tabs from registry
      (tabs)/index.tsx                            dashboard screen
      (tabs)/settings.tsx
    core/
      dates.ts                                    local date, week range
      auth/validate.ts
      auth/AuthProvider.tsx
      auth/deleteAccount.ts
      profile/profile.ts                          types, needsTimezoneSync, useProfile
      profile/useTimezoneSync.ts
      modules/registry.ts                         manifest type + createRegistry
      offline/ids.ts                              newId
      offline/writes.ts                           upsertRecord, defaults, useWriteRecord
      offline/syncStatus.ts                       useSyncStatus
      offline/clearUserData.ts
      offline/OfflineProvider.tsx
      offline/SyncIndicator.tsx
      supabase/secureStorage.ts
      supabase/client.ts
      dashboard/WidgetBoundary.tsx
      dashboard/Dashboard.tsx
    ui/
      theme.ts, Text.tsx, Button.tsx, Card.tsx, Screen.tsx
    modules/
      index.ts                                    the registry instance (empty for now)
```

Tests sit beside the code in `__tests__/` folders: `src/core/__tests__/`, `src/ui/__tests__/`.

---

### Task 1: Scaffold the Expo project with Jest

**Files:**
- Create (via scaffold): `package.json`, `app.json`, `tsconfig.json`, `assets/`
- Modify: `package.json`, `app.json`, `tsconfig.json`, `.gitignore`, `../.gitignore`
- Create: `src/app/_layout.tsx` (temporary), `src/core/__tests__/sanity.test.ts` (temporary)

**Interfaces:**
- Produces: `npm test` runs Jest with `jest-expo`; `npm run typecheck` runs `tsc --noEmit`; the `@/` alias maps to `src/`.

- [ ] **Step 1: Scaffold in a temp folder and move it in**

```bash
cd /c/Users/linsh/projects/vstreak/vstreak-mobile
npx create-expo-app@latest _scaffold --yes
ls _scaffold
```

Expected: a default-template project with `app/`, `components/`, `constants/`, `hooks/`, `scripts/`, `assets/`, `package.json`, `app.json`, `tsconfig.json`, `.gitignore`. If the CLI asks for an SDK version, choose the latest.

- [ ] **Step 2: Copy in what we keep, drop the sample code**

```bash
cp _scaffold/package.json _scaffold/app.json _scaffold/tsconfig.json .
cp -r _scaffold/assets .
cp _scaffold/.gitignore .gitignore
printf '\n# secrets and local tooling\n.env\n.env.*\n!.env.example\nsupabase/.temp/\n' >> .gitignore
rm -rf _scaffold
mkdir -p src/app src/core/__tests__ src/ui/__tests__ src/modules
ls -A
```

Expected: `.gitignore  CLAUDE.md  app.json  assets  docs  package.json  src  tsconfig.json`.

- [ ] **Step 3: Allow `.env.example` at the repo root too**

Modify `../.gitignore` (the monorepo root): change the `.env.*` line so it reads:

```
.env
.env.*
!.env.example
```

- [ ] **Step 4: Install dependencies and test tooling**

```bash
npm install
npx expo install jest-expo jest @types/jest @testing-library/react-native react-test-renderer --dev
```

If the install reports a missing peer dependency for `@testing-library/react-native`, install the package it names with `npx expo install <name> --dev`.

- [ ] **Step 5: Point the project at `src/` and add scripts**

In `tsconfig.json`, set the alias to `src`:

```json
"paths": { "@/*": ["./src/*"] }
```

In `package.json`, add (keep the rest of the generated file):

```json
{
  "scripts": {
    "typecheck": "tsc --noEmit",
    "test": "jest"
  },
  "jest": {
    "preset": "jest-expo",
    "moduleNameMapper": { "^@/(.*)$": "<rootDir>/src/$1" }
  }
}
```

In `app.json`, under `expo`, set `"name": "VSTREAK"`, `"slug": "vstreak"`, `"scheme": "vstreak"`, `"userInterfaceStyle": "dark"`.

- [ ] **Step 6: Add a temporary layout and a sanity test**

`src/app/_layout.tsx`:

```tsx
import { Slot } from 'expo-router';

export default function RootLayout() {
  return <Slot />;
}
```

`src/core/__tests__/sanity.test.ts`:

```ts
import { localAlias } from '@/core/__tests__/aliasTarget';

test('jest runs and the @/ alias resolves', () => {
  expect(localAlias()).toBe('ok');
});
```

`src/core/__tests__/aliasTarget.ts`:

```ts
export function localAlias(): string {
  return 'ok';
}
```

- [ ] **Step 7: Run tests and typecheck**

Run: `npm test && npm run typecheck`
Expected: 1 test passes, `tsc` exits 0. If `expo-env.d.ts` is reported missing, run `npx expo customize tsconfig.json` or `npx expo start` once to generate it, then rerun.

- [ ] **Step 8: Commit**

```bash
cd ..
git add .gitignore vstreak-mobile
git commit -m "Scaffold the Expo app with Jest and the src layout"
```

---

### Task 2: Date helpers (local calendar dates and weeks)

**Files:**
- Create: `src/core/dates.ts`
- Test: `src/core/__tests__/dates.test.ts`
- Delete: `src/core/__tests__/sanity.test.ts`, `src/core/__tests__/aliasTarget.ts`

**Interfaces:**
- Produces:
  - `isValidTimeZone(tz: string): boolean`
  - `localDateString(now: Date, timeZone: string): string` (format `YYYY-MM-DD`)
  - `addDays(localDate: string, days: number): string`
  - `weekRange(localDate: string): { start: string; end: string }` (Monday to Sunday)

- [ ] **Step 1: Write the failing tests**

`src/core/__tests__/dates.test.ts`:

```ts
import { addDays, isValidTimeZone, localDateString, weekRange } from '@/core/dates';

describe('localDateString', () => {
  const instant = new Date('2026-01-01T02:00:00Z');

  test('uses the time zone, not UTC', () => {
    expect(localDateString(instant, 'America/Los_Angeles')).toBe('2025-12-31');
    expect(localDateString(instant, 'Asia/Tokyo')).toBe('2026-01-01');
    expect(localDateString(instant, 'UTC')).toBe('2026-01-01');
  });

  test('throws for an invalid time zone', () => {
    expect(() => localDateString(instant, 'Not/AZone')).toThrow();
  });
});

describe('isValidTimeZone', () => {
  test('accepts IANA names and rejects junk', () => {
    expect(isValidTimeZone('Europe/London')).toBe(true);
    expect(isValidTimeZone('Not/AZone')).toBe(false);
  });
});

describe('addDays', () => {
  test('crosses month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-12-21', 0)).toBe('2026-12-21');
  });
});

describe('weekRange', () => {
  test('a Monday starts its own week', () => {
    expect(weekRange('2026-12-21')).toEqual({ start: '2026-12-21', end: '2026-12-27' });
  });

  test('a Sunday belongs to the week that began the previous Monday', () => {
    expect(weekRange('2026-12-27')).toEqual({ start: '2026-12-21', end: '2026-12-27' });
  });

  test('a midweek day maps to its Monday to Sunday', () => {
    expect(weekRange('2026-12-24')).toEqual({ start: '2026-12-21', end: '2026-12-27' });
  });

  test('works across a year boundary', () => {
    expect(weekRange('2027-01-01')).toEqual({ start: '2026-12-28', end: '2027-01-03' });
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx jest src/core/__tests__/dates.test.ts`
Expected: FAIL, "Cannot find module '@/core/dates'".

- [ ] **Step 3: Implement**

`src/core/dates.ts`:

```ts
const pad = (n: number) => String(n).padStart(2, '0');

function parse(localDate: string): [number, number, number] {
  const [y, m, d] = localDate.split('-').map(Number);
  return [y, m, d];
}

function format(date: Date): string {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** The calendar date (YYYY-MM-DD) it is right now in the given IANA time zone. */
export function localDateString(now: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function addDays(localDate: string, days: number): string {
  const [y, m, d] = parse(localDate);
  return format(new Date(Date.UTC(y, m - 1, d + days)));
}

/** Monday to Sunday week containing the given local date. */
export function weekRange(localDate: string): { start: string; end: string } {
  const [y, m, d] = parse(localDate);
  const dayOfWeek = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  const daysBackToMonday = (dayOfWeek + 6) % 7;
  const start = addDays(localDate, -daysBackToMonday);
  return { start, end: addDays(start, 6) };
}
```

- [ ] **Step 4: Run to verify it passes, and remove the sanity test**

```bash
rm src/core/__tests__/sanity.test.ts src/core/__tests__/aliasTarget.ts
npx jest src/core/__tests__/dates.test.ts
```

Expected: all tests PASS. (The alias is now exercised by later tasks.)

- [ ] **Step 5: Commit**

```bash
cd ..
git add vstreak-mobile/src
git commit -m "Add local date and week helpers"
```

---

### Task 3: Theme tokens and shared UI components

**Files:**
- Create: `src/ui/theme.ts`, `src/ui/Text.tsx`, `src/ui/Button.tsx`, `src/ui/Card.tsx`, `src/ui/Screen.tsx`
- Test: `src/ui/__tests__/Button.test.tsx`

**Interfaces:**
- Produces:
  - `theme` (`colors`, `spacing`, `radius`, `font`) and `type Theme`
  - `<Text variant="title" | "body" | "caption" | "label" tone="default" | "muted" | "accent" | "danger">`
  - `<Button title onPress variant="primary" | "ghost" | "danger" disabled? loading? />`
  - `<Card>` (glass surface) and `<Screen>` (safe-area, scrolling page)

- [ ] **Step 1: Write the failing test**

`src/ui/__tests__/Button.test.tsx`:

```tsx
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Button } from '@/ui/Button';

test('calls onPress when pressed', () => {
  const onPress = jest.fn();
  render(<Button title="Save" onPress={onPress} />);
  fireEvent.press(screen.getByText('Save'));
  expect(onPress).toHaveBeenCalledTimes(1);
});

test('does not call onPress when disabled', () => {
  const onPress = jest.fn();
  render(<Button title="Save" onPress={onPress} disabled />);
  fireEvent.press(screen.getByText('Save'));
  expect(onPress).not.toHaveBeenCalled();
});

test('does not call onPress while loading', () => {
  const onPress = jest.fn();
  render(<Button title="Save" onPress={onPress} loading />);
  fireEvent.press(screen.getByRole('button'));
  expect(onPress).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx jest src/ui`
Expected: FAIL, "Cannot find module '@/ui/Button'".

- [ ] **Step 3: Implement the theme and components**

`src/ui/theme.ts`:

```ts
export const theme = {
  colors: {
    background: '#0B0F1A',
    surface: 'rgba(255,255,255,0.06)',
    surfaceStrong: 'rgba(255,255,255,0.10)',
    border: 'rgba(255,255,255,0.12)',
    text: '#F5F7FA',
    textMuted: '#9AA4B2',
    accent: '#7C5CFF',
    danger: '#FF4D5E',
    success: '#2ECC71',
  },
  spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 },
  radius: { sm: 8, md: 14, lg: 22 },
  font: {
    title: { fontSize: 28, fontWeight: '700' as const },
    body: { fontSize: 16, fontWeight: '400' as const },
    label: { fontSize: 14, fontWeight: '600' as const },
    caption: { fontSize: 12, fontWeight: '400' as const },
  },
} as const;

export type Theme = typeof theme;
```

`src/ui/Text.tsx`:

```tsx
import { Text as RNText, type TextProps } from 'react-native';
import { theme } from '@/ui/theme';

type Variant = keyof typeof theme.font;
type Tone = 'default' | 'muted' | 'accent' | 'danger';

const toneColor: Record<Tone, string> = {
  default: theme.colors.text,
  muted: theme.colors.textMuted,
  accent: theme.colors.accent,
  danger: theme.colors.danger,
};

export function Text({
  variant = 'body',
  tone = 'default',
  style,
  ...rest
}: TextProps & { variant?: Variant; tone?: Tone }) {
  return <RNText {...rest} style={[theme.font[variant], { color: toneColor[tone] }, style]} />;
}
```

`src/ui/Button.tsx`:

```tsx
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/ui/Text';
import { theme } from '@/ui/theme';

type Props = {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'ghost' | 'danger';
  disabled?: boolean;
  loading?: boolean;
};

export function Button({ title, onPress, variant = 'primary', disabled, loading }: Props) {
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={inactive ? undefined : onPress}
      style={({ pressed }) => [styles.base, styles[variant], pressed && styles.pressed, inactive && styles.inactive]}
    >
      {loading ? <ActivityIndicator color={theme.colors.text} /> : <Text variant="label">{title}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: { backgroundColor: theme.colors.accent },
  ghost: { backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border },
  danger: { backgroundColor: theme.colors.danger },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  inactive: { opacity: 0.5 },
});
```

`src/ui/Card.tsx`:

```tsx
import { StyleSheet, View, type ViewProps } from 'react-native';
import { theme } from '@/ui/theme';

export function Card({ style, ...rest }: ViewProps) {
  return <View {...rest} style={[styles.card, style]} />;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
  },
});
```

`src/ui/Screen.tsx`:

```tsx
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '@/ui/theme';

export function Screen({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.background },
  content: { padding: theme.spacing.md, gap: theme.spacing.md },
});
```

- [ ] **Step 4: Run tests and typecheck**

Run: `npx jest src/ui && npm run typecheck`
Expected: 3 tests PASS, typecheck clean. If `react-native-safe-area-context` is not installed, run `npx expo install react-native-safe-area-context`.

- [ ] **Step 5: Commit**

```bash
cd ..
git add vstreak-mobile
git commit -m "Add theme tokens and shared UI components"
```

---

### Task 4: Module registry

**Files:**
- Create: `src/core/modules/registry.ts`, `src/modules/index.ts`
- Test: `src/core/__tests__/registry.test.ts`

**Interfaces:**
- Produces:
  - `type ModuleManifest = { id: string; title: string; icon: string; route: string; tabOrder: number; DashboardWidget?: ComponentType; widgetOrder?: number }`
  - `createRegistry(manifests: readonly ModuleManifest[]): ModuleRegistry` with `all()`, `tabs()` (sorted by `tabOrder`) and `widgets()` (manifests that have a widget, sorted by `widgetOrder`, default 0)
  - `type ModuleRegistry`
  - `registry` exported from `@/modules`

- [ ] **Step 1: Write the failing tests**

`src/core/__tests__/registry.test.ts`:

```ts
import { createRegistry, type ModuleManifest } from '@/core/modules/registry';

const Widget = () => null;

const base = (over: Partial<ModuleManifest>): ModuleManifest => ({
  id: 'a',
  title: 'A',
  icon: 'barbell-outline',
  route: 'a',
  tabOrder: 0,
  ...over,
});

test('tabs are sorted by tabOrder', () => {
  const r = createRegistry([base({ id: 'b', route: 'b', tabOrder: 2 }), base({ id: 'a', route: 'a', tabOrder: 1 })]);
  expect(r.tabs().map((m) => m.id)).toEqual(['a', 'b']);
});

test('widgets include only modules with a widget, sorted by widgetOrder', () => {
  const r = createRegistry([
    base({ id: 'a', route: 'a', DashboardWidget: Widget, widgetOrder: 2 }),
    base({ id: 'b', route: 'b' }),
    base({ id: 'c', route: 'c', DashboardWidget: Widget, widgetOrder: 1 }),
  ]);
  expect(r.widgets().map((m) => m.id)).toEqual(['c', 'a']);
});

test('rejects duplicate ids', () => {
  expect(() => createRegistry([base({ id: 'a', route: 'a' }), base({ id: 'a', route: 'b' })])).toThrow(
    'Duplicate module id: a',
  );
});

test('rejects duplicate routes', () => {
  expect(() => createRegistry([base({ id: 'a', route: 'x' }), base({ id: 'b', route: 'x' })])).toThrow(
    'Duplicate module route: x',
  );
});

test('an empty registry is valid', () => {
  const r = createRegistry([]);
  expect(r.tabs()).toEqual([]);
  expect(r.widgets()).toEqual([]);
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx jest src/core/__tests__/registry.test.ts`
Expected: FAIL, "Cannot find module '@/core/modules/registry'".

- [ ] **Step 3: Implement**

`src/core/modules/registry.ts`:

```ts
import type { ComponentType } from 'react';

export type ModuleManifest = {
  /** Unique, stable id, for example "gym". */
  id: string;
  title: string;
  /** An Ionicons glyph name. */
  icon: string;
  /** Route file name under src/app/(tabs)/, for example "gym". */
  route: string;
  tabOrder: number;
  DashboardWidget?: ComponentType;
  widgetOrder?: number;
};

export function createRegistry(manifests: readonly ModuleManifest[]) {
  const ids = new Set<string>();
  const routes = new Set<string>();
  for (const m of manifests) {
    if (ids.has(m.id)) throw new Error(`Duplicate module id: ${m.id}`);
    if (routes.has(m.route)) throw new Error(`Duplicate module route: ${m.route}`);
    ids.add(m.id);
    routes.add(m.route);
  }

  return {
    all: (): ModuleManifest[] => [...manifests],
    tabs: (): ModuleManifest[] => [...manifests].sort((a, b) => a.tabOrder - b.tabOrder),
    widgets: (): ModuleManifest[] =>
      manifests.filter((m) => m.DashboardWidget).sort((a, b) => (a.widgetOrder ?? 0) - (b.widgetOrder ?? 0)),
  };
}

export type ModuleRegistry = ReturnType<typeof createRegistry>;
```

`src/modules/index.ts`:

```ts
import { createRegistry } from '@/core/modules/registry';

// To add a tracker: create src/modules/<name>/manifest.ts, import it here,
// and add a one-line route file at src/app/(tabs)/<route>.tsx.
export const registry = createRegistry([]);
```

- [ ] **Step 4: Run to verify it passes**

Run: `npx jest src/core/__tests__/registry.test.ts && npm run typecheck`
Expected: 5 tests PASS, typecheck clean.

- [ ] **Step 5: Commit**

```bash
cd ..
git add vstreak-mobile/src
git commit -m "Add the module registry"
```

---

### Task 5: Secure session storage and the Supabase client

**Files:**
- Create: `src/core/supabase/secureStorage.ts`, `src/core/supabase/client.ts`, `.env.example`
- Test: `src/core/__tests__/secureStorage.test.ts`

**Interfaces:**
- Produces:
  - `type KeyValueStore = { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void>; removeItem(key: string): Promise<void> }`
  - `createLargeSecureStore(deps: { secret: KeyValueStore; plain: KeyValueStore; randomBytes: (n: number) => Uint8Array }): KeyValueStore`
  - `supabase` (the configured client) from `@/core/supabase/client`

Background: SecureStore cannot hold values over about 2 KB and a session token can be larger. The documented pattern keeps a random AES key per value in SecureStore and the encrypted value in AsyncStorage.

- [ ] **Step 1: Install dependencies**

```bash
npx expo install expo-secure-store @react-native-async-storage/async-storage react-native-get-random-values react-native-url-polyfill
npm install @supabase/supabase-js aes-js
npm install --save-dev @types/aes-js
```

- [ ] **Step 2: Write the failing tests**

`src/core/__tests__/secureStorage.test.ts`:

```ts
import { createLargeSecureStore, type KeyValueStore } from '@/core/supabase/secureStorage';

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => void data.set(k, v),
    removeItem: async (k) => void data.delete(k),
  };
}

let counter = 0;
const randomBytes = (n: number) => Uint8Array.from({ length: n }, () => (counter++ * 37) % 256);

function setup() {
  const secret = memoryStore();
  const plain = memoryStore();
  return { secret, plain, store: createLargeSecureStore({ secret, plain, randomBytes }) };
}

const longValue = JSON.stringify({ token: 'x'.repeat(5000), user: 'é ünïcode ✓' });

test('round-trips a value larger than 2 KB', async () => {
  const { store } = setup();
  await store.setItem('sb-session', longValue);
  expect(await store.getItem('sb-session')).toBe(longValue);
});

test('the plain store never holds the plaintext', async () => {
  const { store, plain } = setup();
  await store.setItem('sb-session', longValue);
  expect(plain.data.get('sb-session')).toBeDefined();
  expect(plain.data.get('sb-session')).not.toContain('xxxx');
});

test('returns null for a missing key', async () => {
  const { store } = setup();
  expect(await store.getItem('nope')).toBeNull();
});

test('returns null if the secret key is gone', async () => {
  const { store, secret } = setup();
  await store.setItem('k', 'value');
  secret.data.clear();
  expect(await store.getItem('k')).toBeNull();
});

test('removeItem clears both stores', async () => {
  const { store, secret, plain } = setup();
  await store.setItem('k', 'value');
  await store.removeItem('k');
  expect(plain.data.size).toBe(0);
  expect(secret.data.size).toBe(0);
});

test('overwriting a key replaces the value', async () => {
  const { store } = setup();
  await store.setItem('k', 'one');
  await store.setItem('k', 'two');
  expect(await store.getItem('k')).toBe('two');
});
```

- [ ] **Step 3: Run to verify it fails**

Run: `npx jest src/core/__tests__/secureStorage.test.ts`
Expected: FAIL, "Cannot find module '@/core/supabase/secureStorage'".

- [ ] **Step 4: Implement the storage**

`src/core/supabase/secureStorage.ts`:

```ts
import * as aesjs from 'aes-js';

export type KeyValueStore = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};

type Deps = {
  /** Holds the per-value AES key (for example expo-secure-store). */
  secret: KeyValueStore;
  /** Holds the encrypted value (for example AsyncStorage). */
  plain: KeyValueStore;
  randomBytes: (n: number) => Uint8Array;
};

const toHex = (bytes: Uint8Array) => aesjs.utils.hex.fromBytes(bytes);
const fromHex = (hex: string) => aesjs.utils.hex.toBytes(hex);

export function createLargeSecureStore({ secret, plain, randomBytes }: Deps): KeyValueStore {
  // A fresh random key per stored value, so reusing the CTR counter is safe.
  const cipher = (key: Uint8Array) => new aesjs.ModeOfOperation.ctr(key, new aesjs.Counter(1));

  return {
    async getItem(key) {
      const encrypted = await plain.getItem(key);
      if (encrypted === null) return null;
      const keyHex = await secret.getItem(key);
      if (keyHex === null) return null;
      const bytes = cipher(fromHex(keyHex)).decrypt(fromHex(encrypted));
      return aesjs.utils.utf8.fromBytes(bytes);
    },
    async setItem(key, value) {
      const aesKey = randomBytes(32);
      const encrypted = cipher(aesKey).encrypt(aesjs.utils.utf8.toBytes(value));
      await secret.setItem(key, toHex(aesKey));
      await plain.setItem(key, toHex(encrypted));
    },
    async removeItem(key) {
      await plain.removeItem(key);
      await secret.removeItem(key);
    },
  };
}
```

- [ ] **Step 5: Run to verify it passes**

Run: `npx jest src/core/__tests__/secureStorage.test.ts`
Expected: 6 tests PASS.

- [ ] **Step 6: Add the client and the env template**

`.env.example`:

```
EXPO_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR-PUBLISHABLE-KEY
```

`src/core/supabase/client.ts`:

```ts
import 'react-native-url-polyfill/auto';
import 'react-native-get-random-values';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { createClient } from '@supabase/supabase-js';
import { createLargeSecureStore } from '@/core/supabase/secureStorage';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !publishableKey) {
  throw new Error(
    'Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Copy .env.example to .env and fill them in.',
  );
}

const storage = createLargeSecureStore({
  secret: {
    getItem: (k) => SecureStore.getItemAsync(k),
    setItem: (k, v) => SecureStore.setItemAsync(k, v),
    removeItem: (k) => SecureStore.deleteItemAsync(k),
  },
  plain: AsyncStorage,
  randomBytes: (n) => crypto.getRandomValues(new Uint8Array(n)),
});

export const supabase = createClient(url, publishableKey, {
  auth: {
    storage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Refresh tokens only while the app is in the foreground.
AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
```

- [ ] **Step 7: Typecheck**

Run: `npm run typecheck`
Expected: clean. If TypeScript cannot find a global `crypto`, add `"types": ["react-native"]`-compatible lib config, or declare `declare const crypto: { getRandomValues<T extends ArrayBufferView>(a: T): T };` in `src/types/crypto.d.ts`.

- [ ] **Step 8: Commit**

```bash
cd ..
git add vstreak-mobile
git commit -m "Add the Supabase client with encrypted session storage"
```

---

### Task 6: Profiles table, signup trigger and RLS tests

**Files:**
- Create: `supabase/config.toml` (via init), `supabase/migrations/20261221000000_profiles.sql`, `supabase/tests/profiles_rls_test.sql`

**Interfaces:**
- Produces: table `public.profiles` (`id uuid pk references auth.users on delete cascade`, `display_name text`, `timezone text not null default 'UTC'`, `date_of_birth date`, `gender text check in ('male','female','other')`, `height_cm numeric`, `weight_unit text not null default 'kg' check in ('kg','lb')`, `created_at`, `updated_at`); a signup trigger that creates the row; the reusable function `public.set_updated_at()` that later modules attach to their tables.

- [ ] **Step 1: Initialise Supabase locally**

```bash
npx supabase init
```

Expected: creates `supabase/config.toml`. Answer "no" to the editor-settings prompts if asked.

- [ ] **Step 2: Write the failing pgTAP test**

`supabase/tests/profiles_rls_test.sql`:

```sql
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email)
values
  ('123e4567-e89b-12d3-a456-426614174000', 'user1@test.com'),
  ('987fcdeb-51a2-43d7-9012-345678901234', 'user2@test.com');

-- the signup trigger created a profile for each user
select is(
  (select count(*) from public.profiles)::int,
  2,
  'signup creates a profile row per user'
);

select is(
  (select timezone from public.profiles where id = '123e4567-e89b-12d3-a456-426614174000'),
  'UTC',
  'new profiles default to UTC'
);

-- as user 1
set local role authenticated;
set local request.jwt.claim.sub = '123e4567-e89b-12d3-a456-426614174000';

select results_eq(
  'select count(*) from public.profiles',
  array[1::bigint],
  'user 1 sees only their own profile'
);

select results_eq(
  $$update public.profiles set display_name = 'One' where id = '123e4567-e89b-12d3-a456-426614174000'::uuid returning display_name$$,
  array['One'],
  'user 1 can update their own profile'
);

select is_empty(
  $$update public.profiles set display_name = 'Hacked' where id = '987fcdeb-51a2-43d7-9012-345678901234'::uuid returning 1$$,
  'user 1 cannot update user 2'
);

select throws_ok(
  $$update public.profiles set weight_unit = 'stone' where id = '123e4567-e89b-12d3-a456-426614174000'::uuid$$,
  '23514',
  null,
  'weight_unit only accepts kg or lb'
);

-- deleting the auth user removes the profile (account deletion cascades)
reset role;
delete from auth.users where id = '987fcdeb-51a2-43d7-9012-345678901234';
select is(
  (select count(*) from public.profiles where id = '987fcdeb-51a2-43d7-9012-345678901234')::int,
  0,
  'deleting a user cascades to the profile'
);

select * from finish();
rollback;
```

- [ ] **Step 3: Start the local stack and run the test to verify it fails**

```bash
npx supabase start
npx supabase test db
```

Expected: FAIL, relation "public.profiles" does not exist. (First `supabase start` downloads images and takes a few minutes. Docker Desktop must be running.)

- [ ] **Step 4: Write the migration**

`supabase/migrations/20261221000000_profiles.sql`:

```sql
-- Reusable trigger function: keeps updated_at current. Later modules attach it to their tables.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  timezone text not null default 'UTC',
  date_of_birth date,
  gender text check (gender in ('male', 'female', 'other')),
  height_cm numeric check (height_cm > 0),
  weight_unit text not null default 'kg' check (weight_unit in ('kg', 'lb')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

create policy "profiles select own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

create policy "profiles insert own" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));

create policy "profiles update own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Create the profile row automatically when someone signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
```

- [ ] **Step 5: Apply the migration and run the test to verify it passes**

```bash
npx supabase db reset
npx supabase test db
```

Expected: `Result: PASS`, 7 assertions.

- [ ] **Step 6: Commit**

```bash
cd ..
git add vstreak-mobile/supabase
git commit -m "Add the profiles table with row-level security and signup trigger"
```

---

### Task 7: Authentication (validation, provider, account deletion)

**Files:**
- Create: `src/core/auth/validate.ts`, `src/core/auth/AuthProvider.tsx`, `src/core/auth/deleteAccount.ts`, `supabase/functions/delete-account/index.ts`
- Test: `src/core/__tests__/validate.test.ts`, `src/core/__tests__/AuthProvider.test.tsx`, `src/core/__tests__/deleteAccount.test.ts`

**Interfaces:**
- Consumes: `supabase` from `@/core/supabase/client`.
- Produces:
  - `validateCredentials(email: string, password: string): string | null` (an error message, or `null` when valid)
  - `type AuthResult = { ok: true; needsConfirmation?: boolean } | { ok: false; message: string }`
  - `<AuthProvider>` and `useAuth(): { status: 'loading' | 'signedIn' | 'signedOut'; session: Session | null; signIn(email, password): Promise<AuthResult>; signUp(email, password): Promise<AuthResult>; signOut(): Promise<void> }`
  - `deleteAccount(): Promise<AuthResult>`

- [ ] **Step 1: Write the failing validation tests**

`src/core/__tests__/validate.test.ts`:

```ts
import { validateCredentials } from '@/core/auth/validate';

test('accepts a valid email and password', () => {
  expect(validateCredentials('a@b.co', 'longenough')).toBeNull();
});

test('rejects a malformed email', () => {
  expect(validateCredentials('not-an-email', 'longenough')).toBe('Enter a valid email address.');
  expect(validateCredentials('', 'longenough')).toBe('Enter a valid email address.');
});

test('trims whitespace around the email', () => {
  expect(validateCredentials('  a@b.co  ', 'longenough')).toBeNull();
});

test('rejects a short password', () => {
  expect(validateCredentials('a@b.co', 'short')).toBe('Password must be at least 8 characters.');
});
```

- [ ] **Step 2: Run to verify it fails, then implement**

Run: `npx jest src/core/__tests__/validate.test.ts`
Expected: FAIL, module not found.

`src/core/auth/validate.ts`:

```ts
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateCredentials(email: string, password: string): string | null {
  if (!EMAIL.test(email.trim())) return 'Enter a valid email address.';
  if (password.length < 8) return 'Password must be at least 8 characters.';
  return null;
}
```

Run again. Expected: 4 tests PASS.

- [ ] **Step 3: Write the failing provider tests**

`src/core/__tests__/AuthProvider.test.tsx`:

```tsx
import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AuthProvider, useAuth } from '@/core/auth/AuthProvider';
import { supabase } from '@/core/supabase/client';

jest.mock('@/core/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: jest.fn(),
      onAuthStateChange: jest.fn(),
      signInWithPassword: jest.fn(),
      signUp: jest.fn(),
      signOut: jest.fn(),
    },
  },
}));

const auth = supabase.auth as unknown as Record<string, jest.Mock>;
const wrapper = ({ children }: { children: ReactNode }) => <AuthProvider>{children}</AuthProvider>;

let emit: (event: string, session: unknown) => void;
const unsubscribe = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  auth.onAuthStateChange.mockImplementation((cb: typeof emit) => {
    emit = cb;
    return { data: { subscription: { unsubscribe } } };
  });
});

test('starts loading, then signedOut when there is no session', async () => {
  auth.getSession.mockResolvedValue({ data: { session: null } });
  const { result } = renderHook(() => useAuth(), { wrapper });
  expect(result.current.status).toBe('loading');
  await waitFor(() => expect(result.current.status).toBe('signedOut'));
});

test('is signedIn when a session is restored', async () => {
  auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } });
  const { result } = renderHook(() => useAuth(), { wrapper });
  await waitFor(() => expect(result.current.status).toBe('signedIn'));
  expect(result.current.session?.user.id).toBe('u1');
});

test('reacts to auth state changes', async () => {
  auth.getSession.mockResolvedValue({ data: { session: null } });
  const { result } = renderHook(() => useAuth(), { wrapper });
  await waitFor(() => expect(result.current.status).toBe('signedOut'));
  act(() => emit('SIGNED_IN', { user: { id: 'u2' } }));
  expect(result.current.status).toBe('signedIn');
  act(() => emit('SIGNED_OUT', null));
  expect(result.current.status).toBe('signedOut');
});

test('signIn returns the error message on failure', async () => {
  auth.getSession.mockResolvedValue({ data: { session: null } });
  auth.signInWithPassword.mockResolvedValue({ error: { message: 'Invalid login credentials' } });
  const { result } = renderHook(() => useAuth(), { wrapper });
  await waitFor(() => expect(result.current.status).toBe('signedOut'));
  let outcome;
  await act(async () => {
    outcome = await result.current.signIn('a@b.co', 'wrongpass1');
  });
  expect(outcome).toEqual({ ok: false, message: 'Invalid login credentials' });
});

test('signUp reports when email confirmation is needed', async () => {
  auth.getSession.mockResolvedValue({ data: { session: null } });
  auth.signUp.mockResolvedValue({ data: { session: null }, error: null });
  const { result } = renderHook(() => useAuth(), { wrapper });
  await waitFor(() => expect(result.current.status).toBe('signedOut'));
  let outcome;
  await act(async () => {
    outcome = await result.current.signUp('a@b.co', 'longenough');
  });
  expect(outcome).toEqual({ ok: true, needsConfirmation: true });
});

test('unsubscribes when unmounted', async () => {
  auth.getSession.mockResolvedValue({ data: { session: null } });
  const { unmount } = renderHook(() => useAuth(), { wrapper });
  unmount();
  expect(unsubscribe).toHaveBeenCalled();
});
```

- [ ] **Step 4: Run to verify it fails, then implement the provider**

Run: `npx jest src/core/__tests__/AuthProvider.test.tsx`
Expected: FAIL, module not found.

`src/core/auth/AuthProvider.tsx`:

```tsx
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/core/supabase/client';

export type AuthResult = { ok: true; needsConfirmation?: boolean } | { ok: false; message: string };
type Status = 'loading' | 'signedIn' | 'signedOut';

type AuthValue = {
  status: Status;
  session: Session | null;
  signIn(email: string, password: string): Promise<AuthResult>;
  signUp(email: string, password: string): Promise<AuthResult>;
  signOut(): Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<Status>('loading');

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setStatus(data.session ? 'signedIn' : 'signedOut');
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setStatus(next ? 'signedIn' : 'signedOut');
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return error ? { ok: false, message: error.message } : { ok: true };
  }, []);

  const signUp = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) return { ok: false, message: error.message };
    return { ok: true, needsConfirmation: !data.session };
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  const value = useMemo(
    () => ({ status, session, signIn, signUp, signOut }),
    [status, session, signIn, signUp, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}
```

Run: `npx jest src/core/__tests__/AuthProvider.test.tsx`
Expected: 6 tests PASS.

- [ ] **Step 5: Write the failing account-deletion tests**

`src/core/__tests__/deleteAccount.test.ts`:

```ts
import { deleteAccount } from '@/core/auth/deleteAccount';
import { supabase } from '@/core/supabase/client';

jest.mock('@/core/supabase/client', () => ({
  supabase: {
    functions: { invoke: jest.fn() },
    auth: { signOut: jest.fn() },
  },
}));

const invoke = supabase.functions.invoke as jest.Mock;
const signOut = supabase.auth.signOut as jest.Mock;

beforeEach(() => jest.clearAllMocks());

test('calls the delete-account function, then signs out locally', async () => {
  invoke.mockResolvedValue({ error: null });
  const result = await deleteAccount();
  expect(invoke).toHaveBeenCalledWith('delete-account');
  expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
  expect(result).toEqual({ ok: true });
});

test('does not sign out if the function fails', async () => {
  invoke.mockResolvedValue({ error: { message: 'boom' } });
  const result = await deleteAccount();
  expect(signOut).not.toHaveBeenCalled();
  expect(result).toEqual({ ok: false, message: 'Could not delete the account. Try again.' });
});
```

- [ ] **Step 6: Run to verify it fails, then implement**

Run: `npx jest src/core/__tests__/deleteAccount.test.ts`
Expected: FAIL, module not found.

`src/core/auth/deleteAccount.ts`:

```ts
import { supabase } from '@/core/supabase/client';
import type { AuthResult } from '@/core/auth/AuthProvider';

export async function deleteAccount(): Promise<AuthResult> {
  const { error } = await supabase.functions.invoke('delete-account');
  if (error) return { ok: false, message: 'Could not delete the account. Try again.' };
  // The server-side user is gone, so only clear the local session.
  await supabase.auth.signOut({ scope: 'local' });
  return { ok: true };
}
```

Run again. Expected: 2 tests PASS.

- [ ] **Step 7: Add the Edge Function**

`supabase/functions/delete-account/index.ts`:

```ts
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  const token = req.headers.get('Authorization')?.replace('Bearer ', '');
  if (!token) return json(401, { error: 'Missing token' });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  // Identify the caller from their own token; never trust a user id sent in the body.
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return json(401, { error: 'Invalid token' });

  const { error: deleteError } = await admin.auth.admin.deleteUser(data.user.id);
  if (deleteError) return json(500, { error: 'Delete failed' });

  return json(200, { ok: true });
});
```

- [ ] **Step 8: Verify the function locally**

```bash
npx supabase functions serve delete-account
```

In a second terminal, create a test user and call the function with their token (replace the values from `npx supabase status`):

```bash
curl -s -X POST "http://127.0.0.1:54321/auth/v1/signup" -H "apikey: <publishable key>" -H "Content-Type: application/json" -d '{"email":"del@test.com","password":"longenough1"}'
curl -s -X POST "http://127.0.0.1:54321/functions/v1/delete-account" -H "Authorization: Bearer <access_token from signup>"
```

Expected: `{"ok":true}`, and the user no longer appears in `npx supabase db query "select email from auth.users"` (or in Studio). If the function cannot read `SUPABASE_SERVICE_ROLE_KEY`, check the current Edge Function secret names in the Supabase docs and adjust.

- [ ] **Step 9: Typecheck and commit**

```bash
npm run typecheck
cd ..
git add vstreak-mobile
git commit -m "Add auth provider, credential validation and account deletion"
```

---

### Task 8: Offline write layer

**Files:**
- Create: `src/core/offline/ids.ts`, `writes.ts`, `syncStatus.ts`, `clearUserData.ts`, `OfflineProvider.tsx`, `SyncIndicator.tsx`
- Test: `src/core/__tests__/ids.test.ts`, `writes.test.tsx`, `clearUserData.test.ts`

**Interfaces:**
- Consumes: `supabase` from `@/core/supabase/client`; `Text` and `theme` from `@/ui`.
- Produces:
  - `newId(random?: (n: number) => Uint8Array): string` (UUID v4)
  - `type WriteRequest = { table: string; row: { id: string } & Record<string, unknown> }`
  - `upsertRecord(req: WriteRequest): Promise<void>` (upsert with `onConflict: 'id'`; throws on error)
  - `WRITE_KEY`, `registerWriteDefaults(client: QueryClient): void`, `useWriteRecord()` (a mutation taking `WriteRequest`)
  - `useSyncStatus(): { pending: number; paused: number }`
  - `clearUserData(client: QueryClient, persister: { removeClient(): Promise<void> | void }): Promise<void>`
  - `createAppQueryClient(): QueryClient`, `queryClient`, `persister`, `<OfflineProvider>`, `<SyncIndicator />`

- [ ] **Step 1: Install dependencies**

```bash
npm install @tanstack/react-query @tanstack/react-query-persist-client @tanstack/query-async-storage-persister
npx expo install @react-native-community/netinfo
```

- [ ] **Step 2: Write the failing id test, then implement**

`src/core/__tests__/ids.test.ts`:

```ts
import { newId } from '@/core/offline/ids';

test('produces a v4 UUID from the given bytes', () => {
  const allOnes = () => new Uint8Array(16).fill(0xff);
  expect(newId(allOnes)).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
});

test('has the canonical UUID shape for varied bytes', () => {
  const bytes = () => Uint8Array.from({ length: 16 }, (_, i) => i * 13);
  expect(newId(bytes)).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test('does not mutate the bytes it was given', () => {
  const source = new Uint8Array(16).fill(0xff);
  newId(() => source);
  expect(source[6]).toBe(0xff);
});
```

Run: `npx jest src/core/__tests__/ids.test.ts`
Expected: FAIL, module not found.

`src/core/offline/ids.ts`:

```ts
const defaultRandom = (n: number): Uint8Array => crypto.getRandomValues(new Uint8Array(n));

/** A random (version 4) UUID, generated on the device so offline writes have stable ids. */
export function newId(random: (n: number) => Uint8Array = defaultRandom): string {
  const b = Uint8Array.from(random(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
```

Run again. Expected: 3 tests PASS.

- [ ] **Step 3: Write the failing writes tests**

`src/core/__tests__/writes.test.tsx`:

```tsx
import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { registerWriteDefaults, upsertRecord, useWriteRecord } from '@/core/offline/writes';
import { useSyncStatus } from '@/core/offline/syncStatus';
import { supabase } from '@/core/supabase/client';

jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));

const upsert = jest.fn();
const from = supabase.from as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  upsert.mockResolvedValue({ error: null });
  from.mockReturnValue({ upsert });
  onlineManager.setOnline(true);
});

afterEach(() => onlineManager.setOnline(true));

function setup() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  registerWriteDefaults(client);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
}

test('upsertRecord upserts by id', async () => {
  await upsertRecord({ table: 'pr_records', row: { id: 'r1', reps: 5 } });
  expect(from).toHaveBeenCalledWith('pr_records');
  expect(upsert).toHaveBeenCalledWith({ id: 'r1', reps: 5 }, { onConflict: 'id' });
});

test('upsertRecord throws when Supabase returns an error', async () => {
  upsert.mockResolvedValue({ error: { message: 'nope' } });
  await expect(upsertRecord({ table: 't', row: { id: '1' } })).rejects.toThrow('nope');
});

test('writing the same id twice sends the same upsert key both times', async () => {
  const { wrapper } = setup();
  const { result } = renderHook(() => useWriteRecord(), { wrapper });
  await act(async () => {
    await result.current.mutateAsync({ table: 't', row: { id: 'same', v: 1 } });
    await result.current.mutateAsync({ table: 't', row: { id: 'same', v: 1 } });
  });
  expect(upsert).toHaveBeenCalledTimes(2);
  expect(upsert.mock.calls[0][1]).toEqual({ onConflict: 'id' });
  expect(upsert.mock.calls[1][0].id).toBe('same');
});

test('a write made offline waits, then flushes once when back online', async () => {
  const { wrapper } = setup();
  onlineManager.setOnline(false);
  const { result } = renderHook(() => ({ write: useWriteRecord(), sync: useSyncStatus() }), { wrapper });

  act(() => {
    result.current.write.mutate({ table: 't', row: { id: 'offline-1' } });
  });

  await waitFor(() => expect(result.current.sync).toEqual({ pending: 1, paused: 1 }));
  expect(upsert).not.toHaveBeenCalled();

  act(() => onlineManager.setOnline(true));
  await waitFor(() => expect(upsert).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(result.current.sync).toEqual({ pending: 0, paused: 0 }));
});
```

- [ ] **Step 4: Run to verify it fails, then implement**

Run: `npx jest src/core/__tests__/writes.test.tsx`
Expected: FAIL, module not found.

`src/core/offline/writes.ts`:

```ts
import { useMutation, type QueryClient } from '@tanstack/react-query';
import { supabase } from '@/core/supabase/client';

export type WriteRequest = { table: string; row: { id: string } & Record<string, unknown> };

export const WRITE_KEY = ['write'] as const;

/** Idempotent: the same id always updates the same row, so a retried write cannot duplicate it. */
export async function upsertRecord({ table, row }: WriteRequest): Promise<void> {
  const { error } = await supabase.from(table).upsert(row, { onConflict: 'id' });
  if (error) throw new Error(error.message);
}

/**
 * A default mutation function is required so paused mutations restored from
 * storage after an app restart know how to run.
 */
export function registerWriteDefaults(client: QueryClient): void {
  client.setMutationDefaults(WRITE_KEY, {
    mutationFn: (req: WriteRequest) => upsertRecord(req),
    retry: 3,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 30_000),
  });
}

export function useWriteRecord() {
  return useMutation<void, Error, WriteRequest>({ mutationKey: WRITE_KEY });
}
```

`src/core/offline/syncStatus.ts`:

```ts
import { useMutationState } from '@tanstack/react-query';
import { WRITE_KEY } from '@/core/offline/writes';

/** `pending` counts unfinished writes; `paused` is how many of them are waiting for a connection. */
export function useSyncStatus(): { pending: number; paused: number } {
  const pausedFlags = useMutationState({
    filters: { mutationKey: WRITE_KEY, status: 'pending' },
    select: (mutation) => mutation.state.isPaused,
  });
  return { pending: pausedFlags.length, paused: pausedFlags.filter(Boolean).length };
}
```

Run again. Expected: 4 tests PASS. If the offline test is flaky on timing, increase the `waitFor` timeout to 3000 ms. If `isPaused` is not exposed on the mutation state in the installed version, check the TanStack Query v5 mutation docs for the current paused-state field and use that.

- [ ] **Step 5: Write the failing clear-on-sign-out test, then implement**

`src/core/__tests__/clearUserData.test.ts`:

```ts
import { QueryClient } from '@tanstack/react-query';
import { clearUserData } from '@/core/offline/clearUserData';

test('clears cached queries and the persisted copy', async () => {
  const client = new QueryClient();
  client.setQueryData(['pr_records'], [{ id: '1' }]);
  const persister = { removeClient: jest.fn().mockResolvedValue(undefined) };

  await clearUserData(client, persister);

  expect(client.getQueryData(['pr_records'])).toBeUndefined();
  expect(persister.removeClient).toHaveBeenCalledTimes(1);
});
```

Run: `npx jest src/core/__tests__/clearUserData.test.ts`
Expected: FAIL, module not found.

`src/core/offline/clearUserData.ts`:

```ts
import type { QueryClient } from '@tanstack/react-query';

/**
 * Called on sign-out so the next person on this phone never sees cached data,
 * and never flushes the previous person's queued writes under their own login.
 */
export async function clearUserData(
  client: QueryClient,
  persister: { removeClient(): Promise<void> | void },
): Promise<void> {
  client.clear(); // clears the query cache and the mutation cache
  await persister.removeClient();
}
```

Run again. Expected: PASS.

- [ ] **Step 6: Add the provider and indicator**

`src/core/offline/OfflineProvider.tsx`:

```tsx
import type { ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { QueryClient, onlineManager } from '@tanstack/react-query';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { registerWriteDefaults } from '@/core/offline/writes';

const DAY_MS = 24 * 60 * 60 * 1000;

export function createAppQueryClient(): QueryClient {
  const client = new QueryClient({
    defaultOptions: {
      queries: { gcTime: DAY_MS, staleTime: 30_000, networkMode: 'offlineFirst', retry: 2 },
    },
  });
  registerWriteDefaults(client);
  return client;
}

export const queryClient = createAppQueryClient();
export const persister = createAsyncStoragePersister({ storage: AsyncStorage });

// Tell TanStack Query about real connectivity so paused writes resume on reconnect.
onlineManager.setEventListener((setOnline) =>
  NetInfo.addEventListener((state) => setOnline(!!state.isConnected)),
);

export function OfflineProvider({ children }: { children: ReactNode }) {
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{ persister, maxAge: DAY_MS, buster: '1' }}
      onSuccess={() => {
        void queryClient.resumePausedMutations();
      }}
    >
      {children}
    </PersistQueryClientProvider>
  );
}
```

`src/core/offline/SyncIndicator.tsx`:

```tsx
import { useSyncStatus } from '@/core/offline/syncStatus';
import { Text } from '@/ui/Text';

export function SyncIndicator() {
  const { pending, paused } = useSyncStatus();
  if (pending === 0) return null;
  const label = paused > 0 ? `${paused} change${paused === 1 ? '' : 's'} waiting for connection` : 'Syncing…';
  return (
    <Text variant="caption" tone="muted">
      {label}
    </Text>
  );
}
```

- [ ] **Step 7: Run everything and commit**

```bash
npm test && npm run typecheck
cd ..
git add vstreak-mobile
git commit -m "Add the offline write queue with idempotent upserts"
```

Expected: all suites PASS, typecheck clean.

---

### Task 9: Profile and timezone sync

**Files:**
- Create: `src/core/profile/profile.ts`, `src/core/profile/useTimezoneSync.ts`
- Test: `src/core/__tests__/profile.test.ts`

**Interfaces:**
- Consumes: `useAuth` (Task 7), `useWriteRecord` (Task 8), `isValidTimeZone` (Task 2), `supabase`.
- Produces:
  - `type Profile = { id: string; display_name: string | null; timezone: string; date_of_birth: string | null; gender: 'male' | 'female' | 'other' | null; height_cm: number | null; weight_unit: 'kg' | 'lb' }`
  - `needsTimezoneSync(profileTimeZone: string, deviceTimeZone: string): boolean`
  - `useProfile(): UseQueryResult<Profile>`
  - `useTimezoneSync(): void` (call once inside the signed-in shell)

- [ ] **Step 1: Write the failing test**

`src/core/__tests__/profile.test.ts`:

```ts
import { needsTimezoneSync } from '@/core/profile/profile';

test('syncs when the profile still has the UTC default and the device differs', () => {
  expect(needsTimezoneSync('UTC', 'Asia/Tokyo')).toBe(true);
});

test('does not sync when the profile already has a zone', () => {
  expect(needsTimezoneSync('Europe/London', 'Asia/Tokyo')).toBe(false);
});

test('does not sync when the device is also UTC', () => {
  expect(needsTimezoneSync('UTC', 'UTC')).toBe(false);
});

test('does not sync to an invalid device zone', () => {
  expect(needsTimezoneSync('UTC', 'Not/AZone')).toBe(false);
});
```

- [ ] **Step 2: Run to verify it fails, then implement**

Run: `npx jest src/core/__tests__/profile.test.ts`
Expected: FAIL, module not found.

`src/core/profile/profile.ts`:

```ts
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/core/auth/AuthProvider';
import { isValidTimeZone } from '@/core/dates';
import { supabase } from '@/core/supabase/client';

export type Profile = {
  id: string;
  display_name: string | null;
  timezone: string;
  date_of_birth: string | null;
  gender: 'male' | 'female' | 'other' | null;
  height_cm: number | null;
  weight_unit: 'kg' | 'lb';
};

/** New profiles start as UTC. Replace that with the phone's zone once. */
export function needsTimezoneSync(profileTimeZone: string, deviceTimeZone: string): boolean {
  return profileTimeZone === 'UTC' && deviceTimeZone !== 'UTC' && isValidTimeZone(deviceTimeZone);
}

export function useProfile() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: ['profile', userId],
    enabled: !!userId,
    queryFn: async (): Promise<Profile> => {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', userId!).single();
      if (error) throw new Error(error.message);
      return data as Profile;
    },
  });
}
```

`src/core/profile/useTimezoneSync.ts`:

```ts
import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { needsTimezoneSync, useProfile } from '@/core/profile/profile';
import { useWriteRecord } from '@/core/offline/writes';

/** Sets the profile time zone from the device the first time it is still the UTC default. */
export function useTimezoneSync(): void {
  const { data: profile } = useProfile();
  const { mutate } = useWriteRecord();
  const queryClient = useQueryClient();
  const done = useRef(false);

  useEffect(() => {
    if (!profile || done.current) return;
    const device = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!needsTimezoneSync(profile.timezone, device)) return;
    done.current = true;
    mutate(
      { table: 'profiles', row: { id: profile.id, timezone: device } },
      { onSuccess: () => queryClient.invalidateQueries({ queryKey: ['profile', profile.id] }) },
    );
  }, [profile, mutate, queryClient]);
}
```

- [ ] **Step 3: Run tests, typecheck, commit**

```bash
npx jest src/core/__tests__/profile.test.ts && npm run typecheck
cd ..
git add vstreak-mobile/src
git commit -m "Add the profile query and device time zone sync"
```

Expected: 4 tests PASS, typecheck clean.

---

### Task 10: Dashboard with isolated widgets

**Files:**
- Create: `src/core/dashboard/WidgetBoundary.tsx`, `src/core/dashboard/Dashboard.tsx`
- Test: `src/core/__tests__/Dashboard.test.tsx`

**Interfaces:**
- Consumes: `ModuleRegistry` (Task 4), `SyncIndicator` (Task 8), `Card`, `Text`, `Button`, `Screen` (Task 3).
- Produces: `<WidgetBoundary title>` (error boundary with Retry) and `<Dashboard registry />`.

- [ ] **Step 1: Write the failing tests**

`src/core/__tests__/Dashboard.test.tsx`:

```tsx
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { Dashboard } from '@/core/dashboard/Dashboard';
import { createRegistry } from '@/core/modules/registry';

jest.mock('@/core/offline/SyncIndicator', () => ({ SyncIndicator: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

const manifest = (id: string, widgetOrder: number, Widget: () => React.ReactElement) => ({
  id,
  title: id,
  icon: 'x',
  route: id,
  tabOrder: 0,
  widgetOrder,
  DashboardWidget: Widget,
});

let consoleError: jest.SpyInstance;
beforeEach(() => {
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => consoleError.mockRestore());

test('shows an empty state when no module has a widget', () => {
  render(<Dashboard registry={createRegistry([])} />);
  expect(screen.getByText('No trackers yet')).toBeTruthy();
});

test('renders widgets in widgetOrder', () => {
  const registry = createRegistry([
    manifest('second', 2, () => <Text>Second widget</Text>),
    manifest('first', 1, () => <Text>First widget</Text>),
  ]);
  render(<Dashboard registry={registry} />);
  const labels = screen.getAllByText(/widget$/).map((n) => n.props.children);
  expect(labels).toEqual(['First widget', 'Second widget']);
});

test('a failing widget shows its own error and does not break the others', () => {
  const Broken = () => {
    throw new Error('boom');
  };
  const registry = createRegistry([
    manifest('broken', 1, Broken as () => React.ReactElement),
    manifest('fine', 2, () => <Text>Fine widget</Text>),
  ]);
  render(<Dashboard registry={registry} />);
  expect(screen.getByText('Fine widget')).toBeTruthy();
  expect(screen.getByText('Something went wrong.')).toBeTruthy();
});

test('Retry re-renders the widget', () => {
  let shouldThrow = true;
  const Flaky = () => {
    if (shouldThrow) throw new Error('boom');
    return <Text>Recovered widget</Text>;
  };
  const registry = createRegistry([manifest('flaky', 1, Flaky as () => React.ReactElement)]);
  render(<Dashboard registry={registry} />);
  shouldThrow = false;
  fireEvent.press(screen.getByText('Retry'));
  expect(screen.getByText('Recovered widget')).toBeTruthy();
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx jest src/core/__tests__/Dashboard.test.tsx`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement**

`src/core/dashboard/WidgetBoundary.tsx`:

```tsx
import { Component, type ReactNode } from 'react';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Text } from '@/ui/Text';

type Props = { title: string; children: ReactNode };
type State = { failed: boolean };

/** Keeps one broken widget from taking down the whole dashboard. */
export class WidgetBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Card>
        <Text variant="label">{this.props.title}</Text>
        <Text variant="caption" tone="muted">
          Something went wrong.
        </Text>
        <Button title="Retry" variant="ghost" onPress={() => this.setState({ failed: false })} />
      </Card>
    );
  }
}
```

`src/core/dashboard/Dashboard.tsx`:

```tsx
import type { ModuleRegistry } from '@/core/modules/registry';
import { WidgetBoundary } from '@/core/dashboard/WidgetBoundary';
import { SyncIndicator } from '@/core/offline/SyncIndicator';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

export function Dashboard({ registry }: { registry: ModuleRegistry }) {
  const widgets = registry.widgets();
  return (
    <Screen>
      <Text variant="title">Dashboard</Text>
      <SyncIndicator />
      {widgets.length === 0 ? (
        <Card>
          <Text variant="label">No trackers yet</Text>
          <Text variant="caption" tone="muted">
            Your trackers will show up here as they are added.
          </Text>
        </Card>
      ) : (
        widgets.map(({ id, title, DashboardWidget }) => (
          <WidgetBoundary key={id} title={title}>
            {DashboardWidget ? <DashboardWidget /> : null}
          </WidgetBoundary>
        ))
      )}
    </Screen>
  );
}
```

- [ ] **Step 4: Run to verify it passes**

Run: `npx jest src/core/__tests__/Dashboard.test.tsx && npm run typecheck`
Expected: 4 tests PASS, typecheck clean.

- [ ] **Step 5: Commit**

```bash
cd ..
git add vstreak-mobile/src
git commit -m "Add the dashboard with isolated widget error boundaries"
```

---

### Task 11: App shell, routes and manual check

**Files:**
- Modify: `src/app/_layout.tsx`
- Create: `src/app/sign-in.tsx`, `src/app/(tabs)/_layout.tsx`, `src/app/(tabs)/index.tsx`, `src/app/(tabs)/settings.tsx`
- Modify: `CLAUDE.md`

**Interfaces:**
- Consumes: everything from Tasks 2 to 10.
- Produces: a runnable app. Signed-out users see the sign-in screen, signed-in users see the tabs, and sign-out clears cached data.

- [ ] **Step 1: Root layout with providers and the auth gate**

`src/app/_layout.tsx`:

```tsx
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useQueryClient } from '@tanstack/react-query';
import { AuthProvider, useAuth } from '@/core/auth/AuthProvider';
import { clearUserData } from '@/core/offline/clearUserData';
import { OfflineProvider, persister } from '@/core/offline/OfflineProvider';
import { theme } from '@/ui/theme';

function Gate() {
  const { status } = useAuth();
  const queryClient = useQueryClient();

  // Wipe cached data and queued writes whenever nobody is signed in.
  useEffect(() => {
    if (status === 'signedOut') void clearUserData(queryClient, persister);
  }, [status, queryClient]);

  if (status === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.background, justifyContent: 'center' }}>
        <ActivityIndicator color={theme.colors.accent} />
      </View>
    );
  }

  const signedIn = status === 'signedIn';
  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.background } }}>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <OfflineProvider>
      <AuthProvider>
        <Gate />
      </AuthProvider>
    </OfflineProvider>
  );
}
```

- [ ] **Step 2: Sign-in screen**

`src/app/sign-in.tsx`:

```tsx
import { useState } from 'react';
import { TextInput, StyleSheet } from 'react-native';
import { useAuth } from '@/core/auth/AuthProvider';
import { validateCredentials } from '@/core/auth/validate';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { theme } from '@/ui/theme';

export default function SignIn() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'signIn' | 'signUp'>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const problem = validateCredentials(email, password);
    if (problem) return setMessage(problem);
    setBusy(true);
    setMessage(null);
    const result = mode === 'signIn' ? await signIn(email.trim(), password) : await signUp(email.trim(), password);
    setBusy(false);
    if (!result.ok) setMessage(result.message);
    else if (result.needsConfirmation) setMessage('Check your email to confirm your account, then sign in.');
  }

  return (
    <Screen>
      <Text variant="title">VSTREAK</Text>
      <Card>
        <TextInput
          style={styles.input}
          placeholder="Email"
          placeholderTextColor={theme.colors.textMuted}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        <TextInput
          style={styles.input}
          placeholder="Password"
          placeholderTextColor={theme.colors.textMuted}
          secureTextEntry
          autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
          value={password}
          onChangeText={setPassword}
        />
        {message ? <Text variant="caption" tone="danger">{message}</Text> : null}
        <Button title={mode === 'signIn' ? 'Sign in' : 'Create account'} onPress={submit} loading={busy} />
        <Button
          title={mode === 'signIn' ? 'Need an account? Sign up' : 'Have an account? Sign in'}
          variant="ghost"
          onPress={() => {
            setMode(mode === 'signIn' ? 'signUp' : 'signIn');
            setMessage(null);
          }}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 48,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: theme.spacing.md,
    color: theme.colors.text,
    backgroundColor: theme.colors.surface,
  },
});
```

- [ ] **Step 3: Tabs layout and screens**

`src/app/(tabs)/_layout.tsx`:

```tsx
import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useTimezoneSync } from '@/core/profile/useTimezoneSync';
import { registry } from '@/modules';
import { theme } from '@/ui/theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

export default function TabsLayout() {
  useTimezoneSync();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: { backgroundColor: theme.colors.background, borderTopColor: theme.colors.border },
        tabBarActiveTintColor: theme.colors.accent,
        tabBarInactiveTintColor: theme.colors.textMuted,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Dashboard', tabBarIcon: ({ color, size }) => <Ionicons name="grid-outline" color={color} size={size} /> }}
      />
      {registry.tabs().map((m) => (
        <Tabs.Screen
          key={m.id}
          name={m.route}
          options={{
            title: m.title,
            tabBarIcon: ({ color, size }) => <Ionicons name={m.icon as IconName} color={color} size={size} />,
          }}
        />
      ))}
      <Tabs.Screen
        name="settings"
        options={{ title: 'Settings', tabBarIcon: ({ color, size }) => <Ionicons name="settings-outline" color={color} size={size} /> }}
      />
    </Tabs>
  );
}
```

`src/app/(tabs)/index.tsx`:

```tsx
import { Dashboard } from '@/core/dashboard/Dashboard';
import { registry } from '@/modules';

export default function DashboardScreen() {
  return <Dashboard registry={registry} />;
}
```

`src/app/(tabs)/settings.tsx`:

```tsx
import { Alert } from 'react-native';
import { useAuth } from '@/core/auth/AuthProvider';
import { deleteAccount } from '@/core/auth/deleteAccount';
import { SyncIndicator } from '@/core/offline/SyncIndicator';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

export default function Settings() {
  const { session, signOut } = useAuth();

  function confirmDelete() {
    Alert.alert('Delete account', 'This permanently deletes your account and all your data.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const result = await deleteAccount();
          if (!result.ok) Alert.alert('Error', result.message);
        },
      },
    ]);
  }

  return (
    <Screen>
      <Text variant="title">Settings</Text>
      <Card>
        <Text variant="label">Signed in as</Text>
        <Text tone="muted">{session?.user.email}</Text>
        <SyncIndicator />
      </Card>
      <Button title="Sign out" variant="ghost" onPress={() => void signOut()} />
      <Button title="Delete account" variant="danger" onPress={confirmDelete} />
    </Screen>
  );
}
```

- [ ] **Step 4: Update `CLAUDE.md` for the route-file rule**

In `CLAUDE.md`, under "Design", replace the first bullet with:

```
- Modules live in `src/modules/<name>/` and export one manifest. Adding a module means its folder, one line in `src/modules/index.ts`, and a one-line route file in `src/app/(tabs)/`. Modules never import each other. The shell and dashboard talk to modules only through manifests.
```

- [ ] **Step 5: Automated checks**

```bash
npm test && npm run typecheck && npx expo-doctor
```

Expected: all tests PASS, typecheck clean. `expo-doctor` may list dependency version warnings: fix them with `npx expo install --fix`, then rerun.

- [ ] **Step 6: Manual check on a device**

1. `cp .env.example .env` and fill in your hosted Supabase project's URL and publishable key. Apply the migration there with `npx supabase link --project-ref <ref>` then `npx supabase db push`, and deploy the function with `npx supabase functions deploy delete-account`.
2. `npx expo start`, open in Expo Go.
3. Verify: sign up (confirm the email if your project requires it), land on Dashboard showing "No trackers yet", open Settings and see your email.
4. Turn on airplane mode, kill and reopen the app: the signed-in state persists.
5. Sign out: the sign-in screen appears. Sign in again as the same user.
6. Create a second throwaway account and delete it from Settings: the app returns to sign-in and signing in again fails.

- [ ] **Step 7: Commit**

```bash
cd ..
git add vstreak-mobile
git commit -m "Wire the app shell: auth gate, tabs, dashboard and settings"
```

---

### Task 12: README and final verification

**Files:**
- Create: `README.md`

- [ ] **Step 1: Write the project README**

`README.md`:

```markdown
# VSTREAK Mobile

A cross-platform (iOS and Android) personal life-tracking app: gym PRs, finance, tasks with XP and streaks, a dashboard and an assistant. Built with Expo, TypeScript and Supabase.

## Setup

1. Install Node.js LTS and Docker Desktop.
2. `npm install`
3. `cp .env.example .env` and fill in your Supabase project URL and publishable key.
4. `npx expo start` and open the app in Expo Go or an emulator.

## Scripts

- `npm test`: unit and component tests
- `npm run typecheck`: TypeScript check
- `npx supabase start`: local Supabase stack (needs Docker)
- `npx supabase test db`: database and row-level security tests

## Structure

- `src/app`: routes only
- `src/core`: auth, Supabase client, offline writes, dates, module registry, dashboard
- `src/ui`: theme tokens and shared components
- `src/modules`: one folder per tracker
- `supabase`: migrations, tests and Edge Functions
- `docs/superpowers`: design spec and implementation plans
```

- [ ] **Step 2: Full verification**

```bash
npm test && npm run typecheck && npx supabase test db
cd ..
git status --short
grep -rniE "claude|anthropic|co-authored" --include=*.md vstreak-mobile | grep -v "CLAUDE.md"
```

Expected: all tests PASS, pgTAP `Result: PASS`, working tree clean apart from the README, and the grep prints nothing.

- [ ] **Step 3: Commit**

```bash
git add vstreak-mobile/README.md
git commit -m "Add the project README"
```

---

## Self-Review

**Spec coverage (foundation scope):**

- App shell with Expo Router, auth gate, theme: Tasks 1, 3, 11.
- Data layer with TanStack Query, no direct Supabase calls from screens: Task 8 (screens use `useProfile` and `useWriteRecord`).
- Module contract and registry, dashboard from manifests: Tasks 4, 10, 11.
- Supabase client with publishable key only, session storage pattern for tokens over 2 KB: Task 5.
- `profiles` table, row-level security, signup trigger, cascade on delete: Task 6.
- Dates and timezone helpers, Monday to Sunday weeks, local date versus UTC: Tasks 2, 9.
- Offline: client UUIDs, idempotent upserts, persisted paused mutations with backoff, sync indicator: Task 8.
- Sign-out must not leak or replay another user's cache or queued writes: Tasks 8, 11 (an addition beyond the spec).
- Auth with email and password, account deletion: Tasks 7, 11.
- Error isolation per widget, empty state: Task 10.
- Testing strategy (Jest for pure logic, pgTAP for RLS, component tests): throughout.

**Deliberately not in this plan** (later plans): `body_measurements`, exercises, PRs and the rest of gym, finance, tasks and the XP ledger, the muscle map, the assistant, social sign-in, a profile-editing screen.

**Type consistency check:** `WriteRequest` and `WRITE_KEY` defined in Task 8 and used in Tasks 8 and 9. `AuthResult` defined in Task 7 and used in Tasks 7 and 11. `ModuleRegistry` and `createRegistry` defined in Task 4 and used in Tasks 4, 10 and 11. `needsTimezoneSync`, `useProfile` and `useTimezoneSync` defined and used consistently in Task 9 and Task 11. `isValidTimeZone` defined in Task 2 and used in Task 9.

**Known soft spots to verify while executing:** the exact `useMutationState` paused-state field in the installed TanStack Query version (Task 8), the Edge Function secret names (Task 7 step 8), and Expo template contents after scaffolding (Task 1).
