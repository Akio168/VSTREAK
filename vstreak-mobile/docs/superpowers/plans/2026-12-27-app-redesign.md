# App Redesign Implementation Plan

> **For implementers:** Work through the tasks in order, one at a time; they share one checkout. Steps use checkbox (`- [ ]`) syntax, and every task ends with a commit.

**Goal:** Light and dark appearance with a new Gym tab (Stage 1), the Summary dashboard with a flat muscle map (Stage 2), and a rotatable 3D body (Stage 3).

**Spec:** `docs/superpowers/specs/2026-12-27-app-redesign-design.md`. Mockups: `docs/design/gym-mockup.html`, `docs/design/dashboard-summary.html`.

**Tech stack:** Expo SDK 58, TypeScript, Expo Router, TanStack Query v5, `expo-image`, `react-native-svg`, Jest with React Native Testing Library v14. Stage 3 adds `expo-gl` and `three`.

## Global constraints

- All commands run in `vstreak-mobile/`. `@/` maps to `src/`.
- Modules never import each other. `src/core` and `src/ui` never import from a module. Screens stay thin; calculations live in plain, tested functions.
- Colours come only from `useTheme()` or `createStyles()`. The two exceptions are the demo control's dark overlay and its white text.
- Never show zeros or an empty message while the data is still `undefined`.
- Touch targets are at least 44 pt. Text uses the shared `Text` component and scales with the system size.
- Never commit an exercise image. Before every commit run `git status --short` and check that no `.webp` and no export folder is listed. Export only into `dist/`, which is ignored: exported images have hashed names without an extension and are easy to miss.
- The Testing Library calls `render`, `fireEvent` and `act` are async. `jest.mock` factories may only use outer variables whose names start with `mock`. Tests never import the real Supabase client.
- Every task ends with `npm test` and `npm run typecheck` passing. The starting point is 59 suites and 466 tests. A test may change only where its task says so.
- Commits are authored by the repo owner only: no co-author trailers and no tool attribution lines. Do not push or merge.
- Look up library APIs in the SDK 58 docs before using one that is not already in the code.

## Task overview

| # | Stage | Task | Owner | Needs |
|---|---|---|---|---|
| 1 | 1 | Theme and base components | UI/UX | |
| 2 | 1 | Convert screens and charts | UI/UX | 1 |
| 3 | 1 | Convert routes, follow the system setting, delete the old colours | Full-stack | 2 |
| 4 | 1 | Demo image pipeline | Full-stack | |
| 5 | 1 | Region map, filters and labels | Full-stack | |
| 6 | 1 | Workout controls hook | Full-stack | |
| 7 | 1 | List components | UI/UX | 1 |
| 8 | 1 | Demo view, exercise row and credit | UI/UX | 4, 5, 7 |
| 9 | 1 | Gym tab and picker | UI/UX | 5, 6, 8 |
| 10 | 1 | Exercise page | UI/UX | 5, 8 |
| 11 | 1 | Credits in the manifest and Settings | Full-stack | 7, 8 |
| 12 | 1 | Documents and full check | Full-stack | 1 to 11 |
| 12b | 1 | Phone check | UI/UX | 12 |
| 13 | 2 | Widget list in the manifest | Full-stack | 12b |
| 14 | 2 | Muscle intensity | Full-stack | 5 |
| 15 | 2 | Records and week calculations | Full-stack | 14 |
| 16 | 2 | Dashboard data hooks | Full-stack | 15 |
| 17 | 2 | Flat body map and segmented control | UI/UX | 14 |
| 18 | 2 | Gym widgets | UI/UX | 6, 16, 17 |
| 19 | 2 | Register the widgets and full check | Full-stack | 13, 18 |
| 19b | 2 | Phone check | UI/UX | 19 |
| 20 | 3 | Throwaway 3D test on the phone | UI/UX | 19b |
| 21 | 3 | Dependencies, model asset and name mapping | Full-stack | 20 passed |
| 22 | 3 | 3D body view with fallback | UI/UX | 21 |
| 23 | 3 | Credit, documents and full check | Full-stack | 22 |
| 23b | 3 | Phone check | UI/UX | 23 |

**Backend:** no task. Every read is on existing tables, and the policies in `20261222000000_gym_schema.sql` and the grants in `20261225000000_table_grants.sql` already cover them. If a phone check shows "permission denied" on `exercise_regions`, the grants migration has not been applied to the hosted project; applying it needs the owner's approval.

Tasks 4, 5 and 6 do not depend on 1 to 3 and may be done first.

---

# Stage 1: appearance and Gym tab

### Task 1: Theme and base components

**Owner:** UI/UX

**Files:**
- Modify: `src/ui/theme.ts`, `Text.tsx`, `Button.tsx`, `Card.tsx`, `Screen.tsx`, `TextField.tsx` (all in `src/ui/`)
- Test: `src/ui/__tests__/theme.test.tsx`

**Produces:**
- `type Scheme`, `type Palette`, `palettes: Record<Scheme, Palette>`, `type AppTheme = { scheme: Scheme; colors: Palette }`
- `useTheme(): AppTheme`
- `createStyles(build: (t: AppTheme) => styles): () => styles` (call the result as a hook: `const styles = useStyles()`)
- `theme.spacing`, `theme.radius`, `theme.font` stay static. `theme.colors` stays until Task 3.
- `Text` variants: `largeTitle`, `title`, `heading`, `headline`, `body`, `label`, `footnote`, `caption`, `number`. Tones: `default`, `muted`, `accent`, `danger`, `onTint`.

- [ ] **Step 1: Write the failing test** `src/ui/__tests__/theme.test.tsx`

```tsx
import { renderHook } from '@testing-library/react-native';
import { createStyles, palettes, useTheme } from '@/ui/theme';

const mockScheme = jest.fn();
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockScheme() }));

test.each([
  ['light', 'light'],
  ['dark', 'dark'],
  [null, 'dark'],
])('system appearance %s gives the %s theme', async (system, expected) => {
  mockScheme.mockReturnValue(system);
  const { result } = await renderHook(() => useTheme());
  expect(result.current.scheme).toBe(expected);
});

test('createStyles follows the appearance', async () => {
  const useStyles = createStyles(({ colors }) => ({ box: { backgroundColor: colors.card } }));
  mockScheme.mockReturnValue('light');
  const { result, rerender } = await renderHook(() => useStyles());
  expect(result.current.box.backgroundColor).toBe(palettes.light.card);
  mockScheme.mockReturnValue('dark');
  await rerender({});
  expect(result.current.box.backgroundColor).toBe(palettes.dark.card);
});

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};

test.each(['light', 'dark'] as const)('%s text colours reach 4.5:1 on every surface they sit on', (scheme) => {
  const c = palettes[scheme];
  for (const surface of [c.background, c.card, c.fill]) {
    for (const text of [c.text, c.textMuted, c.danger]) expect(contrast(text, surface)).toBeGreaterThanOrEqual(4.5);
  }
  for (const surface of [c.background, c.card]) expect(contrast(c.tint, surface)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(c.onTint, c.tintFill)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(c.demoText, c.demoBackground)).toBeGreaterThanOrEqual(4.5);
});
```

- [ ] **Step 2: Run it.** `npx jest src/ui/__tests__/theme` fails: `useTheme` is not exported.

- [ ] **Step 3: Extend `src/ui/theme.ts`.** Keep the current `theme` object and add this around it (the import goes first):

```ts
import { StyleSheet, useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

// ... the existing `theme` object ...

export type Scheme = 'light' | 'dark';

export type Palette = {
  background: string;
  card: string;
  fill: string;
  text: string;
  textMuted: string;
  separator: string;
  /** Accent for text, icons and thin marks. */
  tint: string;
  /** Accent for filled controls; carries `onTint` text. */
  tintFill: string;
  onTint: string;
  danger: string;
  /** Backdrop and text of exercise demos. The same in both appearances, because the images have this backdrop. */
  demoBackground: string;
  demoText: string;
  /** Muscle intensity, level 0 (not trained) to 4 (hardest). */
  heat: readonly [string, string, string, string, string];
};

export const palettes: Record<Scheme, Palette> = {
  dark: {
    background: '#000000',
    card: '#1C1C1E',
    fill: '#2C2C2E',
    text: '#FFFFFF',
    textMuted: '#98989F',
    separator: '#38383A',
    tint: '#9D85FF',
    tintFill: '#7450F5',
    onTint: '#FFFFFF',
    danger: '#FF6961',
    demoBackground: '#D5EFFA',
    demoText: '#4A5A63',
    heat: ['#2C2C2E', '#5C2B29', '#96302A', '#D03A31', '#FF5A4F'],
  },
  light: {
    background: '#F2F2F7',
    card: '#FFFFFF',
    fill: '#E9E9EE',
    text: '#000000',
    textMuted: '#636366',
    separator: '#D8D8DC',
    tint: '#5B3DD6',
    tintFill: '#6344E0',
    onTint: '#FFFFFF',
    danger: '#C4000F',
    demoBackground: '#D5EFFA',
    demoText: '#4A5A63',
    heat: ['#E5E5EA', '#FFD2CE', '#FF968E', '#F2483D', '#B80F12'],
  },
};

export type AppTheme = { scheme: Scheme; colors: Palette };

const themes: Record<Scheme, AppTheme> = {
  dark: { scheme: 'dark', colors: palettes.dark },
  light: { scheme: 'light', colors: palettes.light },
};

/** Follows the system appearance. An unknown appearance counts as dark. */
export function useTheme(): AppTheme {
  return themes[useColorScheme() === 'light' ? 'light' : 'dark'];
}

type AnyStyles = Record<string, ViewStyle | TextStyle | ImageStyle>;

/** Builds one StyleSheet per appearance, once, and returns a hook that picks the current one. */
export function createStyles<T extends AnyStyles>(build: (t: AppTheme) => T): () => T {
  const sheets: Record<Scheme, T> = {
    dark: StyleSheet.create(build(themes.dark)),
    light: StyleSheet.create(build(themes.light)),
  };
  return function useStyles() {
    return sheets[useTheme().scheme];
  };
}
```

In `theme.font`, replace the entries with: `largeTitle` 34/700, `title` 28/700, `heading` 20/700, `headline` 17/600, `body` 17/400, `label` 15/600, `footnote` 13/400, `caption` 12/400, and `number` `{ fontSize: 28, fontWeight: '600' as const, fontVariant: ['tabular-nums' as const] }`. Delete the final `export type Theme` line if nothing imports it. Change `radius` to `{ sm: 8, md: 12, lg: 12 }`.

- [ ] **Step 4: Convert the base components.** Replace each static style sheet that holds a colour with `const useStyles = createStyles(({ colors }) => ({ ... }))` below the component.
  - `Text`: move the tone colours inside the component: `{ default: colors.text, muted: colors.textMuted, accent: colors.tint, danger: colors.danger, onTint: colors.onTint }[tone]`. The module-level map cannot follow the setting.
  - `Button`: `minHeight` 50 (never a fixed height, or large text is cut off), radius 12, label variant `headline`. `primary` = `tintFill` with tone `onTint`; `ghost` = `fill`, no border, default tone; `danger` = `fill` with tone `danger`. Pressed: opacity 0.6. The spinner uses the label's colour. Props do not change.
  - `Card`: `card` background, radius 12, no border.
  - `Screen`: `background`.
  - `TextField`: `fill` background, no border, radius 10, font size 17, placeholder `textMuted`.

- [ ] **Step 5: Verify.** `npm test` and `npm run typecheck` pass with no other test changed.

- [ ] **Step 6: Commit** `Add light and dark palettes and restyle the base components`

---

### Task 2: Convert screens and charts

**Owner:** UI/UX

**Files (all modify):** `src/ui/charts/{BarChart,LineChart,ChartFrame}.tsx`, `src/core/body/BodyStatsScreen.tsx`, `src/modules/gym/screens/{ExerciseForm,GymHome,History,QuickLog}.tsx`

**Needs:** `useTheme`, `createStyles` (Task 1).

- [ ] **Step 1: Charts.** Line, dots and bars use `colors.tint`; the ring around dots uses `colors.card` instead of `chartSurface`; the baseline uses `colors.separator`. Read them with `useTheme()` before the early return for empty data, because hooks must run on every render. `ChartFrame` uses only spacing and stays as it is.
- [ ] **Step 2: Screens.** `ExerciseForm`: selected chips use `tintFill` with tone `onTint`, others `fill`; region rows use `card`. `QuickLog`: the switch track uses `tintFill` and `fill`. The other files use only spacing; leave them unless they name a colour.
- [ ] **Step 3: Check.** `git grep -n "theme.colors" -- src` lists only `src/app/` files and the definition in `theme.ts`.
- [ ] **Step 4: Verify** with `npm test` and `npm run typecheck`. No test changes are expected.
- [ ] **Step 5: Commit** `Use the themed colours in the screens and charts`

---

### Task 3: Convert routes, follow the system setting, delete the old colours

**Owner:** Full-stack

**Files:**
- Modify: `app.json`, `src/app/_layout.tsx`, `src/app/(tabs)/_layout.tsx`, `src/app/(tabs)/gym/_layout.tsx`, `src/app/sign-in.tsx`, `src/ui/theme.ts`

- [ ] **Step 1: `app.json`.** Set `"userInterfaceStyle": "automatic"`. In the `expo-splash-screen` plugin set `"backgroundColor": "#F2F2F7"` and add `"dark": { "backgroundColor": "#000000", "image": "./assets/images/splash-icon.png" }`. Look at `assets/images/splash-icon.png`: if it cannot be seen on the light background, keep the light splash at `#0B0F1A` and say so in the hand-over.

- [ ] **Step 2: Root layout.** `Gate` uses `StatusBar style="auto"` and wraps the stack in the navigation theme:

```tsx
import { DarkTheme, DefaultTheme, SplashScreen, Stack, ThemeProvider } from 'expo-router';

const { scheme, colors } = useTheme();
const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
const navigationTheme = {
  ...base,
  colors: {
    ...base.colors,
    primary: colors.tint,
    background: colors.background,
    card: colors.background,
    text: colors.text,
    border: colors.separator,
  },
};
// <ThemeProvider value={navigationTheme}> <StatusBar/> <Stack .../> </ThemeProvider>
```

Import our hook as `useTheme` from `@/ui/theme`; `expo-router` exports another hook with the same name. Also paint the window behind the app, so the keyboard and transitions do not flash:

```tsx
import * as SystemUI from 'expo-system-ui';
useEffect(() => {
  void SystemUI.setBackgroundColorAsync(colors.background);
}, [colors.background]);
```

- [ ] **Step 3: Other routes.** Tabs: active `tint`, inactive `textMuted`, bar background `card`, top border `separator`. Gym stack and Body stats header: background `background`, `headerTintColor: colors.tint`, `headerTitleStyle: { color: colors.text }`, `headerShadowVisible: false`. In the gym stack rename the `library` title to "Choose an exercise". `sign-in.tsx`: use `createStyles` with the same input look as `TextField`.

- [ ] **Step 4: Delete `colors` from the `theme` object** in `src/ui/theme.ts`. `npm run typecheck` now names anything that was missed; fix it. `git grep -n "theme.colors" -- src` must be empty.

- [ ] **Step 5: Verify** with `npm test`, `npm run typecheck`, `npx expo-doctor`.

- [ ] **Step 6: First phone check.** Start `npx expo start`, open the app in Expo Go on Android, and switch the phone between light and dark while the app is open. Every tab, header, the tab bar and the status bar icons must follow without a restart. If they do not change, record what `useColorScheme()` returns in Expo Go and stop for review before going on; do not add an in-app switch.

- [ ] **Step 7: Commit** `Follow the system light and dark setting`

---

### Task 4: Demo image pipeline

**Owner:** Full-stack

**Files:**
- Create: `src/modules/gym/demos/demoAssets.ts`, `src/modules/gym/demos/demo.ts`, `scripts/import-exercise-demos.mjs`, `metro.config.js`
- Modify: `.gitignore`, `package.json`, `README.md`
- Test: `src/modules/gym/__tests__/demo.test.ts`

**Produces:** `type ExerciseDemo = { start: number; peak: number }`, `demoFor(slug: string | null, assets?): ExerciseDemo | null`, `hasDemos: boolean`, all from `@/modules/gym/demos/demo`.

- [ ] **Step 1: Ignore the folder first.** Add to `.gitignore` under the exercise media comment:

```
assets/exercise-demos/
```

- [ ] **Step 2: Write the failing test** `src/modules/gym/__tests__/demo.test.ts`

```ts
import { demoFor, hasDemos } from '@/modules/gym/demos/demo';

const assets = { dip: { start: 1, peak: 2 } };

test('finds the demo of a built-in exercise', () => {
  expect(demoFor('dip', assets)).toEqual({ start: 1, peak: 2 });
});

test('custom exercises, unknown slugs and object property names have none', () => {
  expect(demoFor(null, assets)).toBeNull();
  expect(demoFor('cable-woodchop', assets)).toBeNull();
  expect(demoFor('constructor', assets)).toBeNull();
});

test('tests never see the bundled images, on any machine', () => {
  expect(hasDemos).toBe(false);
  expect(demoFor('dip')).toBeNull();
});
```

- [ ] **Step 3: Add the two modules.**

`src/modules/gym/demos/demoAssets.ts`:

```ts
export type ExerciseDemo = { start: number; peak: number };

/**
 * Empty on purpose. The images may not be committed, so metro.config.js swaps this module for
 * assets/exercise-demos/index.js when that git-ignored file exists. Tests and type checks always see this one.
 */
export const demoAssets: Record<string, ExerciseDemo> = {};
```

`src/modules/gym/demos/demo.ts`:

```ts
// Keep this exact specifier: metro.config.js matches it. This is the only file that may import it.
import { demoAssets, type ExerciseDemo } from '@/modules/gym/demos/demoAssets';

export type { ExerciseDemo };

export function demoFor(slug: string | null, assets: Record<string, ExerciseDemo> = demoAssets): ExerciseDemo | null {
  return slug !== null && Object.hasOwn(assets, slug) ? assets[slug] : null;
}

export const hasDemos = Object.keys(demoAssets).length > 0;
```

- [ ] **Step 4: Add `metro.config.js`.**

```js
const fs = require('fs');
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// The exercise images may not be committed. When they have been imported (npm run import-demos), this swaps the
// committed empty map for the generated index. Without them the app builds and shows its "No demo" state.
const EMPTY_MAP = '@/modules/gym/demos/demoAssets';
const generatedIndex = path.join(__dirname, 'assets/exercise-demos/index.js');

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === EMPTY_MAP && fs.existsSync(generatedIndex)) {
    return { type: 'sourceFile', filePath: generatedIndex };
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
```

- [ ] **Step 5: Add `scripts/import-exercise-demos.mjs`** and the script `"import-demos": "node scripts/import-exercise-demos.mjs"` in `package.json`.

```js
// Copies exercise demo stills into the git-ignored assets/exercise-demos/ and writes the index Metro bundles.
// Usage: node scripts/import-exercise-demos.mjs [source folder, default .media/stills]
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(process.argv[2] ?? join(root, '.media/stills'));
const target = join(root, 'assets/exercise-demos');
const seed = readFileSync(join(root, 'supabase/migrations/20261222000100_gym_seed.sql'), 'utf8');
const seeded = [...seed.matchAll(/^ {2}\('([a-z0-9-]+)', '/gm)].map((m) => m[1]);

if (!existsSync(source)) {
  console.error(`No demo images found at ${source}. The app still builds; exercises show "No demo yet".`);
  process.exit(1);
}
const files = new Set(readdirSync(source));
const slugs = seeded.filter((s) => files.has(`${s}-start.webp`) && files.has(`${s}-peak.webp`)).sort();
const known = new Set(slugs.flatMap((s) => [`${s}-start.webp`, `${s}-peak.webp`]));
const unknown = [...files].filter((f) => f.endsWith('.webp') && !known.has(f));

rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
for (const file of known) copyFileSync(join(source, file), join(target, file));
const lines = slugs.map((s) => `  '${s}': { start: require('./${s}-start.webp'), peak: require('./${s}-peak.webp') },`);
writeFileSync(join(target, 'index.js'), `module.exports.demoAssets = {\n${lines.join('\n')}\n};\n`);

console.log(`${slugs.length} of ${seeded.length} exercises have a demo.`);
console.log(`Without a demo: ${seeded.filter((s) => !slugs.includes(s)).join(', ') || 'none'}`);
if (unknown.length > 0) console.warn(`Ignored (no matching exercise or half a pair): ${unknown.join(', ')}`);
```

- [ ] **Step 6: Run it.** `npm run import-demos` prints `65 of 66 exercises have a demo.` and `Without a demo: cable-woodchop`. `git status --short` shows no image and no `assets/exercise-demos`.

- [ ] **Step 7: Prove both builds.**
  - With the images: `npx expo export --platform android --output-dir dist/check` lists `.webp` files from `exercise-demos`. (Nothing imports `demo.ts` until Task 8, so add a temporary `console.log(hasDemos)` import in `GymHome.tsx` for this check and remove it.)
  - Without: rename only `assets/exercise-demos/index.js` to `index.off.js` (the folder must keep its name, because only that name is ignored), export again: it succeeds with none of them. Rename it back and delete `dist/check`.

- [ ] **Step 8: README.** Under Setup add: "Optional: put the RepDB free-tier stills in `.media/stills/` as `<slug>-start.webp` and `<slug>-peak.webp`, run `npm run import-demos` and restart Expo. Without them the app shows 'No demo yet'. The images may not be committed. A cloud build that follows `.gitignore` leaves them out."

- [ ] **Step 9: Verify and commit** `Bundle exercise demos from a git-ignored folder`

---

### Task 5: Region map, filters and labels

**Owner:** Full-stack

**Files:**
- Create: `src/modules/gym/regionMap.ts`, `src/modules/gym/hooks/useRegionMap.ts`, `src/modules/gym/hooks/useExerciseList.ts`
- Modify: `src/modules/gym/keys.ts`, `hooks/useCustomExercise.ts`, `exercises.ts`, `pr.ts`, `src/core/dates.ts`
- Test: `src/modules/gym/__tests__/regionMap.test.ts`, `useExerciseList.test.tsx`, and additions to `readHooks.test.tsx`, `useCustomExercise.test.tsx`, `exercises.test.ts`, `pr.test.ts`, `src/core/__tests__/dates.test.ts`

**Produces:**
- `type RegionShare = { region: Region; weight: number }`, `type RegionMap = Record<string, RegionShare[]>`
- `toRegionMap(rows)`, `withRegions(map, exerciseId, regions)`, `muscleTags(map | undefined, exerciseId): string[]`
- `useRegionMap()`: a query result with `data: RegionMap | undefined`; `gymKeys.regionMap(userId)`
- `type EquipmentFilter = 'all' | Equipment`, `equipmentFilters(exercises): { value: EquipmentFilter; label: string }[]`, `filterExercises(exercises, query, equipment: EquipmentFilter = 'all')`
- `heaviestSet(sets): { weightKg: number; reps: number } | null` in `pr.ts`
- `dayLabel(localDate: string, today: string): string` in `core/dates.ts`
- `useExerciseList()`, the state behind both exercise lists:

```ts
export function useExerciseList(): {
  loading: boolean;                       // the exercises have not loaded
  query: string; setQuery: (text: string) => void;
  filter: EquipmentFilter; setFilter: (filter: EquipmentFilter) => void;
  filters: { value: EquipmentFilter; label: string }[];
  visible: Exercise[];                    // searched, filtered, sorted, without archived ones
  regions: RegionMap | undefined;
};
```

  If the chosen filter disappears (the last "Other" exercise was archived), it falls back to `all`.

- [ ] **Step 1: Write the failing tests.**

`regionMap.test.ts`:

```ts
import { muscleTags, toRegionMap, withRegions } from '@/modules/gym/regionMap';

const map = toRegionMap([
  { exercise_id: 'bench', region: 'triceps', weight: '0.50' },
  { exercise_id: 'bench', region: 'chest', weight: '1.00' },
  { exercise_id: 'curl', region: 'biceps', weight: 1 },
]);

test('groups rows by exercise, converts numeric strings and puts the main muscle first', () => {
  expect(map).toEqual({
    bench: [{ region: 'chest', weight: 1 }, { region: 'triceps', weight: 0.5 }],
    curl: [{ region: 'biceps', weight: 1 }],
  });
});

test('withRegions replaces one exercise and leaves the original alone', () => {
  const next = withRegions(map, 'curl', [{ region: 'forearms', weight: 0.3 }, { region: 'biceps', weight: 1 }]);
  expect(next.curl.map((r) => r.region)).toEqual(['biceps', 'forearms']);
  expect(map.curl).toHaveLength(1);
});

test('muscleTags are readable and empty while loading or unknown', () => {
  expect(muscleTags(toRegionMap([{ exercise_id: 'a', region: 'lower_back', weight: 1 }]), 'a')).toEqual(['Lower back']);
  expect(muscleTags(map, 'nope')).toEqual([]);
  expect(muscleTags(undefined, 'bench')).toEqual([]);
});
```

Further cases to add to the existing files:
- `exercises.test.ts`: the chip and the search combine (`filterExercises(exercises, 'press', 'machine')` gives only Leg press); `'all'` changes nothing; `equipmentFilters` returns All, Free weights, Machines, Cables, Bodyweight, and adds Other only when a non-archived exercise has equipment `other`.
- `pr.test.ts`: `heaviestSet` takes the most weight, breaks ties by reps, ignores warm-ups and sets without weight, and returns null with none.
- `dates.test.ts`, with today `2026-12-25` (a Friday): `2026-12-25` Today, `2026-12-24` Yesterday, `2026-12-23` Wednesday, `2026-12-19` Saturday, `2026-12-18` 18 December, `2025-12-25` 25 December 2025, and a future `2026-12-26` 26 December.
- `readHooks.test.tsx`: `useRegionMap` reads `exercise_regions` with `select('exercise_id,region,weight')`, filters `deleted_at is null`, orders by `exercise_id` then `region`, and pages through two requests.
- `useCustomExercise.test.tsx`: create and update change a loaded region map; when the map is not loaded, neither creates one.
- `useExerciseList.test.tsx`, with mocked query hooks: `loading` until the exercises arrive, search and filter combine, archived exercises are left out, and the fallback to `all`.

- [ ] **Step 2: Implement.** `src/modules/gym/regionMap.ts`:

```ts
import { regionLabel } from '@/modules/gym/customExercise';
import type { Region } from '@/modules/gym/regions';

export type RegionShare = { region: Region; weight: number };

/** Exercise id to its regions, most involved first. A plain object, because the persisted cache is JSON. */
export type RegionMap = Record<string, RegionShare[]>;

export type RegionMapRow = { exercise_id: string; region: Region; weight: number | string };

const byWeight = (a: RegionShare, b: RegionShare) => b.weight - a.weight;

export function toRegionMap(rows: readonly RegionMapRow[]): RegionMap {
  const map: RegionMap = {};
  for (const r of rows) (map[r.exercise_id] ??= []).push({ region: r.region, weight: Number(r.weight) });
  for (const list of Object.values(map)) list.sort(byWeight);
  return map;
}

export const withRegions = (map: RegionMap, exerciseId: string, regions: readonly RegionShare[]): RegionMap => ({
  ...map,
  [exerciseId]: [...regions].sort(byWeight),
});

export const muscleTags = (map: RegionMap | undefined, exerciseId: string): string[] =>
  (map?.[exerciseId] ?? []).map((r) => regionLabel(r.region));
```

`keys.ts`: add `regionMap: (userId: string | undefined) => ['gym', 'region-map', userId] as const`.

`hooks/useRegionMap.ts` follows `useExercises.ts`: `fetchAll` (a user can have more than 1000 region rows), `staleTime` five minutes, result through `toRegionMap`.

`useCustomExercise.ts`: add `putRegionMap(uid, exerciseId, selection)` that works like `putExercises` (return if the cache is `undefined`, cancel the query, then set `withRegions(cur, exerciseId, toRegions(selection))`), and call it in `create` and `update`.

`dayLabel` works on the date strings with `Date.UTC`, like the rest of the file; it uses fixed English names, as the charts do.

- [ ] **Step 3: Verify and commit** `Add the region map, equipment filter and label helpers`

---

### Task 6: Workout controls hook

**Owner:** Full-stack

**Files:**
- Create: `src/modules/gym/hooks/useWorkoutControls.ts`
- Modify: `src/modules/gym/screens/GymHome.tsx` (logic only), `src/app/(tabs)/gym/_layout.tsx`
- Test: `src/modules/gym/__tests__/useWorkoutControls.test.tsx`; `GymHome.test.tsx` stays unchanged and is the safety net

**Produces:**

```ts
export type WorkoutControls = {
  /** Undefined while the sessions load. */
  active: GymSession | null | undefined;
  start: () => void;
  logSet: () => void;
  /** Asks before discarding an empty workout; otherwise finishes and opens the summary. */
  finish: () => void;
};
/** Pass `fromOtherTab` when the caller is not inside the gym stack, such as a dashboard widget. */
export function useWorkoutControls(options?: { fromOtherTab?: boolean }): WorkoutControls;
```

- [ ] **Step 1: Move the code.** Move from `GymHome` into the hook, unchanged: reading sessions and history, `activeWorkout`, the focus effect and the `AppState` listener that call `closeStale`, and `onFinish`. `logSet` pushes `/gym/log`. The dashboard will use the same hook; running `closeStale` from two screens is safe, because it works on the updated cache.
- [ ] **Step 2: Keep a way back when coming from the dashboard.** Pushing `/gym/log` from another tab before the Gym tab was ever opened would make the log screen the bottom of the gym stack: no back button, and Done would not lead to the Gym tab. Add to `src/app/(tabs)/gym/_layout.tsx`:

```ts
export const unstable_settings = { anchor: 'index' };
```

With `fromOtherTab`, the hook pushes with `router.push(href('/gym/log'), { withAnchor: true })`, and the same for the summary, so the Gym list lies below. Done and Back then lead to the Gym list. Without the option it calls `router.push` with the path only, which is what the existing tests expect. Test both forms in `useWorkoutControls.test.tsx`. The docs describe `withAnchor` for stacks and do not cover the step from one tab to another, so the phone check in Task 19b decides; if it fails, call `router.navigate(href('/gym'))` before the push.
- [ ] **Step 3: Use it in `GymHome`.** Start workout is shown only when `active === null`.
- [ ] **Step 4: Verify.** `npx jest GymHome` passes with no change to the test file. Then `npm test`, `npm run typecheck`.
- [ ] **Step 5: Commit** `Move the workout controls into a hook`

---

### Task 7: List components

**Owner:** UI/UX

**Files:**
- Create in `src/ui/`: `List.tsx`, `SectionHeader.tsx`, `SearchField.tsx`, `ChipRow.tsx`, `ListScreen.tsx`
- Test: `src/ui/__tests__/lists.test.tsx`

**Produces:**

```ts
// List.tsx
export function List(props: { children: ReactNode }): ReactElement;            // card, radius 12, clips, separators between rows
export function ListRow(props: {
  title: string;
  value?: string;
  onPress?: () => void;                                                         // shows a chevron and has role button
  accessory?: ReactNode;                                                        // replaces the chevron
}): ReactElement;
export function DisclosureRow(props: { title: string; subtitle?: string; value?: string; children: ReactNode }): ReactElement;
// SectionHeader.tsx
export function SectionHeader(props: { title: string; action?: { label: string; onPress: () => void } }): ReactElement;
// SearchField.tsx
export function SearchField(props: { value: string; onChangeText: (text: string) => void; placeholder: string }): ReactElement;
// ChipRow.tsx
export function ChipRow<T extends string>(props: {
  options: readonly { value: T; label: string }[]; value: T; onChange: (value: T) => void; label: string;
}): ReactElement;
// ListScreen.tsx
export function ListScreen<T>(props: {
  data: readonly T[]; keyExtractor: (item: T) => string; renderItem: (item: T, index: number) => ReactElement;
  header: ReactElement; footer?: ReactElement; empty: ReactElement; inStack?: boolean;
}): ReactElement;
```

- [ ] **Step 1: Write the failing tests:** a `ListRow` with `onPress` has role `button` and calls it; `DisclosureRow` hides its children, shows them after a press, and reports `accessibilityState.expanded`; `ChipRow` marks the chosen chip with `accessibilityState.selected` and calls `onChange` with the value; `SearchField` has its placeholder as accessibility label, calls `onChangeText`, and shows a "Clear search" button only when there is text; `ListScreen` shows header, rows and footer, and `empty` when there is no data, with the header still there.
- [ ] **Step 2: Implement.**
  - Rows are at least 44 high (56 with a subtitle). Separators use `StyleSheet.hairlineWidth` and `separator`. `List` skips `null` and `false` children, so a hidden row leaves no double line.
  - Icons come from `Ionicons`: `chevron-forward` (turned 90 degrees when open), `search`, `close-circle`.
  - `ChipRow` is a horizontal `ScrollView` with `keyboardShouldPersistTaps="handled"`. Chips look 34 high as in the mockup and reach 44 with `hitSlop`.
  - `ListScreen` is a `SafeAreaView` with a `FlatList`: `ListHeaderComponent={header}` gets the element, not a component function, so the search field keeps its focus while typing. `keyboardShouldPersistTaps="handled"`, `keyboardDismissMode="on-drag"`, side padding 16. With `inStack` the top safe-area edge is left out, because the native header already covers it.
- [ ] **Step 3: Verify and commit** `Add grouped list, search and chip components`

---

### Task 8: Demo view, exercise row and credit

**Owner:** UI/UX

**Files:**
- Create: `src/ui/useReduceMotion.ts`, `src/modules/gym/components/{ExerciseDemoView,ExerciseRow,RepDbCredit}.tsx`, `src/modules/gym/credits.ts`
- Test: `src/modules/gym/__tests__/ExerciseDemoView.test.tsx`, `ExerciseRow.test.tsx`

**Needs:** `demoFor`, `hasDemos`, `ExerciseDemo` (Task 4); `muscleTags`, `RegionMap` (Task 5).

**Produces:**
- `useReduceMotion(): boolean | null`
- `ExerciseDemoView({ name, demo }: { name: string; demo: ExerciseDemo | null })`
- `ExerciseRow({ exercise, regions, position, onPress }: { exercise: Exercise; regions: RegionMap | undefined; position: { first: boolean; last: boolean }; onPress: () => void })`
- `RepDbCredit()`, which renders nothing when `hasDemos` is false
- `REPDB_CREDIT = { text: 'Exercise data by RepDB (repdb.co)', url: 'https://repdb.co' }` in `credits.ts`

- [ ] **Step 1: Write the failing test** `ExerciseDemoView.test.tsx`

```tsx
import { AccessibilityInfo } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ExerciseDemoView } from '@/modules/gym/components/ExerciseDemoView';

jest.mock('expo-router', () => {
  const React = require('react');
  return { useFocusEffect: (callback: () => void) => React.useEffect(callback, [callback]) };
});

const demo = { start: 1, peak: 2 };
let reduce: jest.SpyInstance;
beforeEach(() => {
  reduce = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});
afterEach(() => reduce.mockRestore());

test('shows both positions and toggles between Pause and Play', async () => {
  await render(<ExerciseDemoView name="Dip" demo={demo} />);
  expect(screen.getByLabelText('Dip, start and peak positions')).toBeTruthy();
  await waitFor(() => expect(screen.getByText('Pause')).toBeTruthy());
  await fireEvent.press(screen.getByText('Pause'));
  expect(screen.getByText('Play')).toBeTruthy();
  await fireEvent.press(screen.getByText('Play'));
  expect(screen.getByText('Pause')).toBeTruthy();
});

test('with reduce motion on, nothing loops and a button switches the position', async () => {
  reduce.mockResolvedValue(true);
  await render(<ExerciseDemoView name="Dip" demo={demo} />);
  expect(screen.getByTestId('demo-peak')).toHaveStyle({ opacity: 0 });
  await fireEvent.press(screen.getByText('Show peak'));
  expect(screen.getByTestId('demo-peak')).toHaveStyle({ opacity: 1 });
  expect(screen.getByText('Show start')).toBeTruthy();
  expect(screen.queryByText('Pause')).toBeNull();
});

test('without a demo it says so and has no control', async () => {
  await render(<ExerciseDemoView name="Cable woodchop" demo={null} />);
  expect(screen.getByText('No demo yet')).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
});
```

`ExerciseRow.test.tsx`: mock `@/modules/gym/demos/demo` with a `mockDemoFor`. Cases: name and the first two muscles joined by a comma ("Chest, Triceps"); "No demo" in place of the picture; the equipment label while the regions are `undefined`; the press calls `onPress`; the name keeps `testID="exercise-name"`.

- [ ] **Step 2: Add `src/ui/useReduceMotion.ts`.**

```ts
import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** Whether the system asks for less motion. Null until the setting has been read. */
export function useReduceMotion(): boolean | null {
  const [reduce, setReduce] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(
      (value) => active && setReduce(value),
      () => undefined,
    );
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return reduce;
}
```

- [ ] **Step 3: Add `ExerciseDemoView.tsx`.**

```tsx
import { useCallback, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import type { ExerciseDemo } from '@/modules/gym/demos/demo';
import { Text } from '@/ui/Text';
import { createStyles } from '@/ui/theme';
import { useReduceMotion } from '@/ui/useReduceMotion';

const CYCLE_MS = 2400;

/** Start and peak positions, cross-faded in a loop. With reduce motion on, a button switches between them instead. */
export function ExerciseDemoView({ name, demo }: { name: string; demo: ExerciseDemo | null }) {
  const styles = useStyles();
  const reduceMotion = useReduceMotion();
  const [paused, setPaused] = useState(false);
  const [showPeak, setShowPeak] = useState(false);
  const [{ phase, fade }] = useState(() => {
    const value = new Animated.Value(0);
    // Built once: a new interpolation on every render could flash when Pause is pressed.
    return { phase: value, fade: value.interpolate({ inputRange: [0, 0.35, 0.5, 0.85, 1], outputRange: [0, 0, 1, 1, 0] }) };
  });
  const stoppedAt = useRef(0);
  const running = demo !== null && !paused && reduceMotion === false;

  useFocusEffect(
    useCallback(() => {
      if (!running) return;
      const loop = Animated.loop(
        Animated.timing(phase, { toValue: 1, duration: CYCLE_MS, easing: Easing.linear, useNativeDriver: true }),
      );
      if (stoppedAt.current === 0) {
        loop.start();
      } else {
        // Finish the interrupted cycle first, so resuming never jumps.
        Animated.timing(phase, {
          toValue: 1,
          duration: (1 - stoppedAt.current) * CYCLE_MS,
          easing: Easing.linear,
          useNativeDriver: true,
        }).start(({ finished }) => {
          if (!finished) return;
          phase.setValue(0);
          loop.start();
        });
      }
      return () => {
        loop.stop();
        phase.stopAnimation((value) => {
          stoppedAt.current = value % 1;
        });
      };
    }, [running, phase]),
  );

  if (demo === null) {
    return (
      <View style={[styles.frame, styles.empty]}>
        <Text style={styles.emptyText}>No demo yet</Text>
      </View>
    );
  }

  const opacity = reduceMotion ? (showPeak ? 1 : 0) : fade;
  const label = reduceMotion ? (showPeak ? 'Show start' : 'Show peak') : paused ? 'Play' : 'Pause';

  return (
    <View style={styles.frame}>
      <View accessible accessibilityRole="image" accessibilityLabel={`${name}, start and peak positions`} style={StyleSheet.absoluteFill}>
        <Image source={demo.start} contentFit="contain" style={StyleSheet.absoluteFill} />
        <Animated.View testID="demo-peak" style={[StyleSheet.absoluteFill, { opacity }]}>
          <Image source={demo.peak} contentFit="contain" style={StyleSheet.absoluteFill} />
        </Animated.View>
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => (reduceMotion ? setShowPeak((v) => !v) : setPaused((v) => !v))}
        style={({ pressed }) => [styles.control, pressed && styles.pressed]}
      >
        <Text style={styles.controlText}>{label}</Text>
      </Pressable>
    </View>
  );
}

const useStyles = createStyles(({ colors }) => ({
  frame: { width: '100%', aspectRatio: 1, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.demoBackground },
  empty: { alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: colors.demoText },
  control: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    minHeight: 44,
    minWidth: 72,
    paddingHorizontal: 14,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.62)',
  },
  controlText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  pressed: { opacity: 0.6 },
}));
```

- [ ] **Step 4: Add the row and the credit.** The row is 72 high with a 56 pt picture, radius 8, on `demoBackground`; name `headline`, muscles `footnote` muted, chevron at the end. The list card is drawn by the rows (rounded at `first` and `last`), because a `FlatList` cannot wrap its rows in one card. The picture is an `expo-image` with `recyclingKey={exercise.id}` and `accessible={false}`; the whole row is one button. The credit opens the address with `Linking.openURL` from `react-native` and has role `link`.
- [ ] **Step 5: Verify and commit** `Add the exercise demo, row and credit components`

---

### Task 9: Gym tab and picker

**Owner:** UI/UX

**Files:**
- Modify: `src/modules/gym/screens/GymHome.tsx`, `Library.tsx`, `src/modules/gym/components/ActiveWorkoutCard.tsx`
- Test: `GymHome.test.tsx`, `Library.test.tsx`

**Needs:** `useWorkoutControls` (6), `ListScreen` and friends (7), `ExerciseRow`, `RepDbCredit` (8), `useExerciseList` (5).

- [ ] **Step 1: Change the tests first.** Allowed changes in `GymHome.test.tsx`:
  - Mock `useRegionMap`, and `@/modules/gym/demos/demo`.
  - "the buttons navigate": the "Browse exercises" press and its expected path are removed; the list replaces that button.
  - Names now also appear in the exercise list. The Recent tests press inside `within(screen.getByTestId('recent'))`, and the two archived tests check inside it.
  - PR lines are inside a closed row: press `PRs this week` first, then expect the same text. "No PRs yet this week." is the row's subtitle and needs no press. The Loading test expects the subtitle `Loading…` and exercises loaded.
  - All workout, Finish, discard, stale-closing and Progress tests stay as they are.

  New tests: tapping an exercise in the list opens `/gym/exercise/<id>`; search and chip together narrow the list; no match shows "No exercises match your search." with the search field still there; Add opens `/gym/exercise/new`; "Loading exercises…" while they load.

  `Library.test.tsx`: the equipment label test now expects muscles from a mocked region map; the other tests stay, including `replace('/gym/log?exerciseId=2')` on tap and "Add custom exercise".

- [ ] **Step 2: Build `GymHome`** in the order given in section 4 of the spec. Header content:
  1. `Text variant="largeTitle"` "Gym", then today's line, muted, with the current wording.
  2. `active` set: `ActiveWorkoutCard`. Otherwise Start workout (primary, only when `active === null`) and Log a set (ghost).
  3. `List` with History, Progress, Body stats.
  4. Recent (`testID="recent"`), up to five rows: tapping the name logs, "Details" opens the page.
  5. `List` with one `DisclosureRow` "PRs this week": subtitle "Loading…", "No PRs yet this week." or the number, with one line per PR inside.
  6. `SectionHeader` "Exercises" with the action Add (accessibility label "Add custom exercise"), `SearchField`, `ChipRow`.

  Footer: `RepDbCredit`.

- [ ] **Step 3: Build `Library`** as `ListScreen inStack` with the Add custom exercise button, search, chips and the same rows.
- [ ] **Step 4: `ActiveWorkoutCard`:** timer in the `number` variant; Finish is `ghost`. Text and test IDs stay.
- [ ] **Step 5: Verify and commit** `Redesign the Gym tab and the exercise picker`

---

### Task 10: Exercise page

**Owner:** UI/UX

**Files:**
- Modify: `src/modules/gym/screens/ExerciseDetail.tsx`
- Create: `src/modules/gym/components/StatCard.tsx` (`{ label: string; value: string; note?: string }`)
- Test: `ExerciseDetail.test.tsx`

**Needs:** `ExerciseDemoView`, `RepDbCredit` (8), `heaviestSet`, `dayLabel`, `muscleTags`, `useRegionMap` (5).

- [ ] **Step 1: Change the tests first.** Allowed changes:
  - The `expo-router` mock gains `useFocusEffect` (as in Task 8) and `dismissTo: mockDismissTo`. Mock `useRegionMap`.
  - "Best estimated 1RM: 116.7 kg" becomes `Est. 1RM` and `116.7 kg`. "Best reps: 11" becomes `Best reps` and `11`.
  - The rep-max lines are inside a closed `Rep maxes` row: press it first.
  - After archiving, expect `mockDismissTo` with `/gym` instead of `replace('/gym/library')`.

  New tests: the tags in order of involvement; "No demo yet" for a custom exercise; `Heaviest set` shows `100 kg × 5`; a set dated today reads "Today"; an exercise with only warm-up sets shows no Records heading.

- [ ] **Step 2: Build the page** in the order of section 4 of the spec. Two `StatCard`s side by side stack when the font scale is above 1.3. Recent sets are `ListRow`s with the day at the left and the set at the right; warm-ups are marked "Warm-up". The equipment label stays under the name.
- [ ] **Step 3: Archiving** calls `router.dismissTo(href('/gym'))`.
- [ ] **Step 4: Verify and commit** `Redesign the exercise page with demos and records`

---

### Task 11: Credits in the manifest and Settings

**Owner:** Full-stack

**Files:**
- Modify: `src/core/modules/registry.ts`, `src/modules/gym/manifest.ts`, `src/app/(tabs)/settings.tsx`
- Test: `src/core/__tests__/registry.test.ts`, `src/modules/gym/__tests__/manifest.test.ts`

**Produces:** `type ModuleCredit = { text: string; url: string }`, `ModuleManifest.credits?: readonly ModuleCredit[]`, `registry.credits(): ModuleCredit[]` (all modules, in tab order).

- [ ] **Step 1: Failing tests:** `credits()` joins the entries of all modules and is empty without any; the gym manifest lists `REPDB_CREDIT`. It is listed even when no images are bundled, so the credit can never be missing from a build that has them.
- [ ] **Step 2: Implement.** Settings: large title; the account card as it is; a `List` with Body stats; Sign out and Delete account as they are; `SectionHeader` "Credits" and a `List` with one row per credit that opens its address.
- [ ] **Step 3: Verify and commit** `Show third-party credits in Settings`

---

### Task 12: Documents and full check

**Owner:** Full-stack

**Files:** `CLAUDE.md`, `docs/superpowers/specs/2026-12-27-app-redesign-design.md`, `../README.md`

- [ ] **Step 1: Documents.** `CLAUDE.md`: replace "Look: dark mode, glassmorphism, smooth micro-interactions." with "Look: iOS-standard styling that follows the system light or dark setting."; add to the design rules "Colours come from `useTheme()` or `createStyles()` in `src/ui/theme.ts`." and "Exercise images are never committed; see the README." The root README has uncommitted edits by the owner: change only the status and roadmap lines that Stage 1 makes untrue, and leave that file out of the commit unless the owner's edits have been committed.
- [ ] **Step 2: Full check.** `npm test`, `npm run typecheck`, `npx expo-doctor`, and an Android and an iOS export to `dist/check`, which is then deleted. `git ls-files | grep -i webp` prints nothing.
- [ ] **Step 3: Commit** `Document the new appearance and Gym tab`

---

### Task 12b: Stage 1 phone check

**Owner:** UI/UX. Report each point as passed, failed or not tested. Fix styling faults; hand logic faults to full-stack.

- [ ] **Android in Expo Go, light and dark** (restart Metro after `npm run import-demos`):
  - The list scrolls smoothly and pictures appear without gaps; typing in the search field does not close the keyboard.
  - The demo fades evenly; Pause freezes it mid-fade; Play goes on without a jump; it stops behind the log screen.
  - Reduce motion on: no movement, and the button switches the picture.
  - Cable woodchop and a custom exercise show the empty state.
  - Log a set from the tab, from Recent and from an exercise page; start and finish a workout; edit and archive a custom exercise.
  - Airplane mode: the list, tags and pictures still work, and a logged set syncs later.
  - Largest text size and TalkBack on both changed screens.
  - The placements in section 4 of the spec that are not in the mockup are shown to the owner.
  - iOS: the same in short, on a phone if one is available. Otherwise state that iOS was only exported.

---

# Stage 2: dashboard

### Task 13: Widget list in the manifest

**Owner:** Full-stack

**Files:**
- Modify: `src/core/modules/registry.ts`, `src/core/dashboard/Dashboard.tsx`, `src/core/dates.ts`
- Test: `registry.test.ts`, `Dashboard.test.tsx`, `dates.test.ts`

**Produces:**

```ts
export type ModuleWidget = { id: string; order: number; title: string; Component: ComponentType };
// ModuleManifest: DashboardWidget and widgetOrder are removed, widgets?: readonly ModuleWidget[] is added
// registry.widgets(): ModuleWidget[] of all modules, sorted by order, then id
export function longDate(localDate: string): string; // "Friday 25 December"
```

- [ ] **Step 1: Change the tests first.** Registry: widgets of two modules are mixed by `order`; duplicate widget ids throw `Duplicate widget id: x`; no widgets gives `[]`. Dashboard: the test helper builds `widgets: [{ id, order, title: id, Component }]`; the existing cases (empty state, order, one failing widget, retry) keep their meaning; new: the title "Summary" and the date in the profile time zone (mock `useProfile`).
- [ ] **Step 2: Implement.** `Dashboard` shows `longDate` in capitals as `footnote`, "Summary" as `largeTitle`, `SyncIndicator`, then the widgets, each in `WidgetBoundary`.
- [ ] **Step 3: Verify and commit** `Let modules contribute several dashboard widgets`

---

### Task 14: Muscle intensity

**Owner:** Full-stack

**Files:**
- Create: `src/ui/bodyGroups.ts`, `src/modules/gym/muscles.ts`
- Test: `src/modules/gym/__tests__/muscles.test.ts`

**Produces:** `MUSCLE_GROUPS`, `MuscleGroup`, `muscleGroupLabel`, `HeatLevel`, `MuscleLevels` in `@/ui/bodyGroups`; `heatLevel`, `MuscleIntensity`, `muscleIntensity(sets, regions, range)`, `levelsOf(list)` in `@/modules/gym/muscles`.

- [ ] **Step 1: Write the failing test.**

```ts
import { heatLevel, levelsOf, muscleIntensity } from '@/modules/gym/muscles';
import type { RegionMap } from '@/modules/gym/regionMap';
import type { GymSet } from '@/modules/gym/types';

const week = { start: '2026-12-21', end: '2026-12-27' };
const aSet = (exerciseId: string, localDate = '2026-12-22', isWarmup = false): GymSet => ({
  id: `${exerciseId}-${localDate}`,
  sessionId: 's',
  exerciseId,
  weightKg: 50,
  reps: 8,
  isWarmup,
  performedAt: `${localDate}T10:00:00.000Z`,
  localDate,
  createdAt: `${localDate}T10:00:00.000Z`,
});
const regions: RegionMap = {
  press: [{ region: 'front_delts', weight: 1 }, { region: 'triceps', weight: 0.5 }, { region: 'side_delts', weight: 0.4 }],
};
const find = (list: ReturnType<typeof muscleIntensity>, group: string) => list.find((m) => m.group === group);

test.each([[0, 0], [0.2, 1], [4.9, 1], [5, 2], [8.9, 2], [9, 3], [12.9, 3], [13, 4], [40, 4]])('heatLevel(%s) is %s', (sets, level) => {
  expect(heatLevel(sets)).toBe(level);
});

test('a set counts once per group, at its most involved region', () => {
  const list = muscleIntensity([aSet('press'), aSet('press')], regions, week);
  expect(find(list, 'shoulders')).toEqual({ group: 'shoulders', sets: 2, level: 1 });
  expect(find(list, 'triceps')).toEqual({ group: 'triceps', sets: 1, level: 1 });
  expect(list[0].group).toBe('shoulders');
  expect(list).toHaveLength(14);
});

test('warm-ups, other weeks and exercises without regions do not count; the week includes both ends', () => {
  const sets = [aSet('press', '2026-12-21'), aSet('press', '2026-12-27'), aSet('press', '2026-12-20'), aSet('press', '2026-12-28'), aSet('press', '2026-12-22', true), aSet('unknown')];
  expect(find(muscleIntensity(sets, regions, week), 'shoulders')?.sets).toBe(2);
});

test('ten sets at 0.5 are exactly 5, not just under', () => {
  const list = muscleIntensity(Array.from({ length: 10 }, () => aSet('press')), regions, week);
  expect(levelsOf(list)).toMatchObject({ triceps: 2, shoulders: 3, chest: 0 });
});
```

- [ ] **Step 2: Implement.** `src/ui/bodyGroups.ts`:

```ts
export const MUSCLE_GROUPS = [
  'chest', 'shoulders', 'upper_back', 'lats', 'lower_back', 'biceps', 'triceps',
  'forearms', 'abs', 'obliques', 'glutes', 'quads', 'hamstrings', 'calves',
] as const;

export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export const muscleGroupLabel = (group: MuscleGroup): string => {
  const text = group.replace('_', ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** 0 = not trained, 4 = hardest. */
export type HeatLevel = 0 | 1 | 2 | 3 | 4;
export type MuscleLevels = Readonly<Record<MuscleGroup, HeatLevel>>;
```

`src/modules/gym/muscles.ts`:

```ts
import type { RegionMap } from '@/modules/gym/regionMap';
import type { Region } from '@/modules/gym/regions';
import type { GymSet } from '@/modules/gym/types';
import { MUSCLE_GROUPS, type HeatLevel, type MuscleGroup, type MuscleLevels } from '@/ui/bodyGroups';

const GROUP_OF: Record<Region, MuscleGroup> = {
  chest: 'chest',
  front_delts: 'shoulders',
  side_delts: 'shoulders',
  rear_delts: 'shoulders',
  biceps: 'biceps',
  triceps: 'triceps',
  forearms: 'forearms',
  upper_back: 'upper_back',
  lats: 'lats',
  lower_back: 'lower_back',
  abs: 'abs',
  obliques: 'obliques',
  glutes: 'glutes',
  quads: 'quads',
  hamstrings: 'hamstrings',
  calves: 'calves',
};

export function heatLevel(sets: number): HeatLevel {
  if (sets <= 0) return 0;
  if (sets < 5) return 1;
  if (sets < 9) return 2;
  if (sets < 13) return 3;
  return 4;
}

export type MuscleIntensity = { group: MuscleGroup; sets: number; level: HeatLevel };

/** Weighted working sets per muscle group in the date range (inclusive), hardest first. Every group is listed. */
export function muscleIntensity(
  sets: readonly GymSet[],
  regions: RegionMap,
  range: { start: string; end: string },
): MuscleIntensity[] {
  const totals = new Map<MuscleGroup, number>();
  for (const s of sets) {
    if (s.isWarmup || s.localDate < range.start || s.localDate > range.end) continue;
    // One set counts once per group, at the weight of the group's most involved region.
    const share = new Map<MuscleGroup, number>();
    for (const { region, weight } of regions[s.exerciseId] ?? []) {
      const group = GROUP_OF[region];
      share.set(group, Math.max(weight, share.get(group) ?? 0));
    }
    for (const [group, weight] of share) totals.set(group, (totals.get(group) ?? 0) + weight);
  }
  return MUSCLE_GROUPS.map((group) => {
    const total = Math.round((totals.get(group) ?? 0) * 10) / 10;
    return { group, sets: total, level: heatLevel(total) };
  }).sort((a, b) => b.sets - a.sets);
}

export const levelsOf = (list: readonly MuscleIntensity[]): MuscleLevels =>
  Object.fromEntries(list.map((m) => [m.group, m.level])) as Record<MuscleGroup, HeatLevel>;
```

- [ ] **Step 3: Verify and commit** `Calculate the week's training intensity per muscle`

---

### Task 15: Records and week calculations

**Owner:** Full-stack

**Files:**
- Create: `src/modules/gym/records.ts`, `src/modules/gym/week.ts`
- Modify: `src/modules/gym/describe.ts`
- Test: `src/modules/gym/__tests__/records.test.ts`, `week.test.ts`, additions to `describe.test.ts` (every row of the table below, in kg and lb)

**Produces:**
- `weekRecords(events: readonly PrEvent[]): PrEvent[]`, `type AllTimeRecord`, `allTimeRecords(exercises, sets): AllTimeRecord[]`
- in `describe.ts`: `recordValue(event: PrEvent, unit): string`, `recordNote(event: PrEvent, unit): string`, `bestValue(record: AllTimeRecord, unit): string`, `bestNote(record: AllTimeRecord, unit): string | null`

| Record | Value | Note |
|---|---|---|
| this week, estimated 1RM | `82.5 kg × 5` | `est. 1RM +2.5 kg` |
| this week, rep record in kg | `82.5 kg × 5` | `+2.5 kg`, or `first at 5 reps` without an earlier value |
| this week, rep record without weight | `11 reps` | `+1 rep` |
| all-time, with an estimate | `110 kg × 5` | `est. 1RM 128.3 kg` |
| all-time, weight without an estimate | `40 kg × 15` | none |
| all-time, no weight | `11 reps` | none |

- in `week.ts`:

```ts
export type WeekDay = {
  localDate: string;
  isToday: boolean;
  isFuture: boolean;
  workingSets: number;
  durationMs: number;
  /** The one or two groups with the most sets that day. */
  topGroups: MuscleGroup[];
  /** Exercises with a record that day. */
  recordExerciseIds: string[];
};
export type WeekInput = {
  sessions: readonly GymSession[]; sets: readonly GymSet[]; regions: RegionMap;
  prs: readonly PrEvent[]; today: string; now: Date;
};
export function weekDays(input: WeekInput): WeekDay[]; // always 7, Monday first

export type WeekNumbers = { workingSets: number; kcal: number; missing: 'none' | 'some' | 'all' };
export function weekNumbers(
  sessions: readonly GymSession[], sets: readonly GymSet[], measurements: readonly BodyMeasurement[], today: string, now: Date,
): WeekNumbers;
```

- [ ] **Step 1: Write the failing tests.** `records.test.ts`:

```ts
import type { PrEvent } from '@/modules/gym/pr';
import { allTimeRecords, weekRecords } from '@/modules/gym/records';
import type { Exercise, GymSet } from '@/modules/gym/types';

const base = { setId: 'a', exerciseId: 'bench', localDate: '2026-12-22', reps: 5, weightKg: 82.5 };
const e1rm: PrEvent = { ...base, kind: 'e1rm', value: 96, previous: 93 };
const repMax: PrEvent = { ...base, kind: 'rep_max', unit: 'kg', value: 82.5, previous: 80 };

test('weekRecords keeps one row per exercise and prefers the estimated 1RM', () => {
  expect(weekRecords([repMax, e1rm])).toEqual([e1rm]);
  const later: PrEvent = { ...repMax, exerciseId: 'row', localDate: '2026-12-24' };
  expect(weekRecords([e1rm, repMax, later])).toEqual([later, e1rm]);
});

test('with only rep records the latest one wins', () => {
  const later: PrEvent = { ...repMax, setId: 'b', localDate: '2026-12-23' };
  expect(weekRecords([later, repMax])).toEqual([later]);
});

const ex = (id: string, kind: Exercise['kind'], archived = false): Exercise => ({ id, userId: null, slug: id, name: id, equipment: 'machine', kind, archived });
const aSet = (exerciseId: string, weightKg: number | null, reps: number, isWarmup = false): GymSet => ({
  id: `${exerciseId}${weightKg}${reps}`, sessionId: 's', exerciseId, weightKg, reps, isWarmup,
  performedAt: '2026-12-22T10:00:00.000Z', localDate: '2026-12-22', createdAt: '2026-12-22T10:00:00.000Z',
});

test('allTimeRecords: best estimated 1RM, best reps without weight, heaviest first', () => {
  const exercises = [ex('bench', 'weighted'), ex('squat', 'weighted'), ex('pull', 'bodyweight'), ex('old', 'weighted', true)];
  const sets = [
    aSet('bench', 80, 5), aSet('bench', 85, 1), aSet('bench', 200, 1, true), aSet('bench', 60, 20),
    aSet('squat', 110, 5), aSet('pull', null, 8), aSet('pull', null, 11), aSet('pull', 20, 5), aSet('old', 300, 1),
  ];
  const rows = allTimeRecords(exercises, sets);
  expect(rows.map((r) => [r.exerciseId, r.weightKg, r.reps])).toEqual([['squat', 110, 5], ['bench', 80, 5], ['pull', 0, 11]]);
  expect(rows[2].e1rm).toBeNull();
});

test('allTimeRecords falls back to the heaviest set when nothing better qualifies', () => {
  const exercises = [ex('raise', 'weighted'), ex('dip', 'bodyweight')];
  const rows = allTimeRecords(exercises, [aSet('raise', 40, 15), aSet('raise', 30, 20), aSet('dip', 10, 8), aSet('dip', 20, 6)]);
  expect(rows.map((r) => [r.exerciseId, r.weightKg, r.reps, r.e1rm])).toEqual([['raise', 40, 15, null], ['dip', 20, 6, null]]);
});
```

`week.test.ts` cases: seven days from Monday with today and future flagged; a day's duration is the sum over the sessions with sets on that local date; warm-ups are not counted; the top groups come from `muscleIntensity` for that single day; a record is listed on its own day and an exercise only once; a day with no sets has zeros and empty lists. `weekNumbers`: only this week counts; `missing` is `all` when every workout of the week lacks a bodyweight, `some` when only a part does, and `none` in a week without workouts; a manual calorie value counts without a bodyweight.

- [ ] **Step 2: Implement.** `records.ts`:

```ts
import { e1rmEligible, estimatedOneRepMax, type PrEvent } from '@/modules/gym/pr';
import type { Exercise, ExerciseKind, GymSet } from '@/modules/gym/types';

/** One row per exercise: the week's estimated 1RM record if there is one, otherwise its rep record; the latest wins. */
export function weekRecords(events: readonly PrEvent[]): PrEvent[] {
  const best = new Map<string, PrEvent>();
  for (const e of events) {
    const current = best.get(e.exerciseId);
    if (current === undefined || rank(e, current) > 0) best.set(e.exerciseId, e);
  }
  return [...best.values()].sort((a, b) => b.localDate.localeCompare(a.localDate));
}

function rank(a: PrEvent, b: PrEvent): number {
  if (a.kind !== b.kind) return a.kind === 'e1rm' ? 1 : -1;
  if (a.kind === 'e1rm') return a.value - b.value;
  return a.localDate.localeCompare(b.localDate) || a.weightKg - b.weightKg || a.reps - b.reps;
}

export type AllTimeRecord = {
  exerciseId: string;
  localDate: string;
  weightKg: number;
  reps: number;
  /** Null when no set qualifies for an estimate: unweighted, more than 12 reps, or a bodyweight exercise. */
  e1rm: number | null;
};

/**
 * The best set of every exercise. Weighted: the best estimated 1RM, or the heaviest set if none qualifies.
 * Bodyweight: the most reps without added weight, or the heaviest set if weight was always added.
 */
export function allTimeRecords(exercises: readonly Exercise[], sets: readonly GymSet[]): AllTimeRecord[] {
  const kinds = new Map(exercises.filter((e) => !e.archived).map((e) => [e.id, e.kind]));
  const best = new Map<string, AllTimeRecord>();
  for (const s of sets) {
    const kind = kinds.get(s.exerciseId);
    if (kind === undefined || s.isWarmup) continue;
    const weightKg = s.weightKg ?? 0;
    const record: AllTimeRecord = {
      exerciseId: s.exerciseId,
      localDate: s.localDate,
      weightKg,
      reps: s.reps,
      e1rm: e1rmEligible(kind, s) ? estimatedOneRepMax(weightKg, s.reps) : null,
    };
    const current = best.get(s.exerciseId);
    if (current === undefined || better(kind, record, current)) best.set(s.exerciseId, record);
  }
  return [...best.values()].sort((a, b) => (b.e1rm ?? 0) - (a.e1rm ?? 0) || b.reps - a.reps);
}

function better(kind: ExerciseKind, a: AllTimeRecord, b: AllTimeRecord): boolean {
  if (kind === 'bodyweight' && (a.weightKg === 0) !== (b.weightKg === 0)) return a.weightKg === 0;
  if (a.e1rm !== null || b.e1rm !== null) return (a.e1rm ?? 0) > (b.e1rm ?? 0);
  return a.weightKg > b.weightKg || (a.weightKg === b.weightKg && a.reps > b.reps);
}
```

`week.ts`: use `weekRange` and `addDays`; calories through the existing `sessionCalories`, `bodyweightOn` and the rule in `weeklyCalories` that skips empty auto sessions.

- [ ] **Step 3: Verify and commit** `Add record lists and week summaries`

---

### Task 16: Dashboard data hooks

**Owner:** Full-stack

**Files:**
- Create: `src/modules/gym/hooks/{useWeekSummary,useMuscleWeek,useRecords}.ts`
- Test: `src/modules/gym/__tests__/dashboardHooks.test.tsx`

**Produces (each returns `null` until all of its data is loaded):**

```ts
useWeekSummary(): { days: WeekDay[]; nameOf: (exerciseId: string) => string } | null;
useWeekNumbers(): WeekNumbers | null;                                   // exported from useWeekSummary.ts
useMuscleWeek(): { list: MuscleIntensity[]; levels: MuscleLevels; trained: boolean } | null;
useRecords(): {
  week: PrEvent[]; allTime: AllTimeRecord[]; nameOf: (exerciseId: string) => string;
  seriesOf: (exerciseId: string) => { kind: ExerciseKind; points: ChartPoint[] };
} | null;
```

- [ ] **Step 1: Failing tests** with mocked query hooks: each returns `null` when any one input is `undefined`; the week follows the profile time zone; `trained` is false for a week without sets; the week's records match `useWeeklyPrs` after `weekRecords`.
- [ ] **Step 2: Implement** with `useMemo` over the query data, like `useWeeklyPrs`. Give each hook the same `options?: { now?: () => Date }` parameter for tests. The date must be read again when the screen gains focus, so that a dashboard left open past midnight shows the new day: use `useNow(60_000)` for the date and memoise on the resulting `today` string.
- [ ] **Step 3: Verify and commit** `Add the dashboard data hooks`

---

### Task 17: Flat body map and segmented control

**Owner:** UI/UX

**Files:**
- Create: `src/ui/body/paths.ts`, `src/ui/body/FlatBody.tsx`, `src/ui/SegmentedControl.tsx`, `src/ui/HeatLegend.tsx`
- Test: `src/ui/__tests__/FlatBody.test.tsx`, `SegmentedControl.test.tsx`

**Produces:**

```ts
export type BodyViewProps = {
  levels: MuscleLevels;
  selected: MuscleGroup | null;
  onSelect: (group: MuscleGroup) => void;
  /** Read by screen readers in place of the drawing. */
  summary: string;
};
export function FlatBody(props: BodyViewProps): ReactElement;
export function SegmentedControl<T extends string>(props: {
  options: readonly { value: T; label: string }[]; value: T; onChange: (value: T) => void; label: string;
}): ReactElement;
export function HeatLegend(): ReactElement;
```

- [ ] **Step 1: Failing tests:** every one of the 14 groups has at least one path; a path of a group at level 3 has the fill `heat[3]` of the current palette, in light and in dark (set the appearance in the test as `theme.test.tsx` does; the Jest preset reports `light` by default); pressing a path calls `onSelect` with its group; with a selection, other groups are drawn at opacity 0.22 and the selected one has an outline; the drawing has the summary as its label.
- [ ] **Step 2: Paths.** Copy the shapes from `figure()` in `docs/design/dashboard-summary.html` (view box 0 0 100 214) into `paths.ts` as `{ view: 'front' | 'back'; group: MuscleGroup | null; d: string }[]`. `traps` becomes `upper_back`, `back` becomes `lats`, `delts` becomes `shoulders`, `hams` becomes `hamstrings`. The front grey shape `M37 64…` is `obliques` and the back grey shape `M41 90…` is `lower_back`. Head and neck have group `null`. Each shape is drawn twice, the second time with `transform="translate(100 0) scale(-1 1)"`.
- [ ] **Step 3: Draw** both figures side by side, 260 high, with "Front" and "Back" below. The view takes its height as given, so that Stage 3 can put its own view in the same place.
- [ ] **Step 4: Verify and commit** `Add the flat body map`

---

### Task 18: Gym widgets

**Owner:** UI/UX

**Files:**
- Create in `src/modules/gym/widgets/`: `WeekWidget.tsx`, `NumbersWidget.tsx`, `WorkoutWidget.tsx`, `MusclesWidget.tsx`, `RecordsWidget.tsx`
- Test: `src/modules/gym/__tests__/widgets.test.tsx`

**Needs:** hooks of Task 16, `useWorkoutControls({ fromOtherTab: true })` (6), `FlatBody`, `SegmentedControl`, `HeatLegend` (17), `List`, `DisclosureRow`, `SectionHeader` (7), `LineChart`.

**Produces:** five components without props.

- [ ] **Step 1: Failing tests:** each widget shows "Loading…" while its hook returns `null`; Week starts on today, and pressing another day shows its details, "Rest day" or "Still to come"; Numbers shows the three calorie states from section 5 of the spec; Workout shows Start workout or the active card; pressing a muscle in the list selects it on the body and pressing it again clears it; the muscle list is closed at first; Records switches between the two lists, shows five all-time rows and "Show all" when there are more, and opens a row to its chart; the two empty record texts.
- [ ] **Step 2: Build** from the mockup and section 5 of the spec.
  - Day buttons are 44 high with labels such as "Monday 21 December, 18 sets"; the selected one is marked as selected. The seven columns share the width.
  - Record rows use `recordValue`, `recordNote`, `bestValue` and `bestNote` from Task 15.
  - Intensity note: "Counted in working sets. Helper muscles count for part of a set."
- [ ] **Step 3: Verify and commit** `Add the gym dashboard widgets`

---

### Task 19: Register the widgets and full check

**Owner:** Full-stack

**Files:** `src/modules/gym/manifest.ts`, `manifest.test.ts`, `CLAUDE.md`

- [ ] **Step 1: Register** `gym-week` 10, `gym-numbers` 20, `gym-workout` 30, `gym-muscles` 40, `gym-records` 50, each with a readable title. Test the order.
- [ ] **Step 2: `CLAUDE.md`:** the manifest contributes a list of widgets.
- [ ] **Step 3: Full check** as in Task 12, step 2. Check that core stays clean: `git grep -n "@/modules" -- src/core src/ui` shows test files only.
- [ ] **Step 4: Commit** `Show the gym widgets on the dashboard`

---

### Task 19b: Stage 2 phone check

**Owner:** UI/UX

- [ ] **Getting back from the dashboard:** close the app fully, open it, and without touching the Gym tab: Start workout, Log a set on the dashboard, log one, Done. The Gym list must appear, and the Gym tab must work normally afterwards. Repeat from a fresh start with Finish workout and Back from the summary.
- [ ] **Light and dark:** log a set in the Gym tab and see the week, numbers, map and records change; every state in section 5 that can be produced; start a workout on the dashboard and finish it in the Gym tab; tap small muscles on the figure (if forearms or obliques are hard to hit, the list is the way to select them); largest text size; TalkBack; airplane mode; opening the dashboard with the full history feels immediate.
- [ ] **iOS:** the same in short, or state that it was not tested.

---

# Stage 3: 3D body

Tasks 21 to 23 depend on the result of Task 20 and are adjusted to it before they start.

### Task 20: Throwaway 3D test on the phone

**Owner:** UI/UX. **Nothing from this task is committed except the results in the spec.**

The owner approves the downloads (`expo-gl`, `expo-asset`, `expo-file-system`, `three`) before this task starts.

- [ ] **Step 1: Set up on a local branch** `spike-3d`: `npx expo install expo-gl expo-asset expo-file-system`, `npm install three@0.170.0`, `npm install -D @types/three@0.170.0`. Add `config.resolver.assetExts.push('glb')` to `metro.config.js`; `glb` is not in the default list. Copy the model to `assets/models/muscles.glb`.
- [ ] **Step 2: A screen** `src/app/spike.tsx` with a `GLView` between two blocks of text in a `ScrollView`. Outline:

```tsx
async function onContextCreate(gl: ExpoWebGLRenderingContext) {
  const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
  // three only needs a size, a style and event methods from the canvas.
  const canvas = { width, height, style: {}, clientWidth: width, clientHeight: height, addEventListener() {}, removeEventListener() {} };
  const renderer = new THREE.WebGLRenderer({ canvas: canvas as unknown as HTMLCanvasElement, context: gl as unknown as WebGL2RenderingContext, alpha: true });
  renderer.setPixelRatio(1); // the drawing buffer is already in physical pixels
  renderer.setSize(width, height, false);

  const asset = Asset.fromModule(require('../../assets/models/muscles.glb'));
  await asset.downloadAsync();
  const bytes = await new File(asset.localUri!).arrayBuffer();
  const gltf = await new GLTFLoader().parseAsync(bytes, '');
  // Scene, lights, camera, materials and colours as in docs/design/dashboard-summary.html.
  renderer.render(scene, camera);
  gl.endFrameEXP(); // every frame needs this
}
```

  Import the loader from `three/examples/jsm/loaders/GLTFLoader.js`. Everything runs on the JavaScript thread; `three` does not work inside worklets. If nothing appears, first draw one cube without the model to see which half fails.

- [ ] **Step 3: Measure** every row of the table in section 6 of the spec, in Expo Go on the owner's Android phone, first with the development bundle and then with `npx expo start --no-dev --minify`. The limits apply to the second. For turning, record the time of 120 frames. For tapping, use `Raycaster`; if it takes over 150 ms, try testing bounding boxes first, then a second render with one flat colour per group and `readPixels`. For draw calls, record `renderer.info.render.calls`; meshes have several parts each, and merging the parts of a mesh is the first remedy for slow turning.
- [ ] **Step 4: Rule out missing browser pieces before calling it a failure.** These are gaps to fill in the test, not limits of the phone:
  - `GLTFLoader` reads `navigator.userAgent`, which may be undefined. If so, define it before parsing.
  - If `three` reports that WebGL 1 is not supported, check whether `gl instanceof WebGLRenderingContext` is true for a context that is really WebGL2, and work around that check.
  - Any other missing global (`TextDecoder`, `self`, `document`) is named in the error.

  If drawing itself fails with 0.170.0, try the current `three` once. If that fails too, stop.
- [ ] **Step 5: Write the results** (phone model, Android version, versions, numbers, pass or fail) into section 6 of the spec, on the main working branch. Delete the spike branch.
- [ ] **Step 6: Commit** `Record the 3D body test results`, and report to the owner. Stage 3 continues only on a pass.

### Task 21: Dependencies, model asset and name mapping

**Owner:** Full-stack

**Files:**
- Modify: `package.json`, `package-lock.json`, `metro.config.js`, `docs/design/model/CREDITS.md`, `.gitignore`
- Move: `docs/design/model/muscles.glb` to `assets/models/muscles.glb` (with `git mv`), and the credits file beside it
- Create: `src/ui/body/modelParts.ts`, `src/ui/body/loadBodyModel.ts`
- Test: `src/ui/__tests__/modelParts.test.ts`

**Produces:** `groupOfPart(nodeName: string): MuscleGroup | null`, `isBackdropPart(nodeName: string): boolean` (names starting with `context`, and `body_context`), `loadBodyModel(): Promise<ArrayBuffer>`.

- [ ] Install the versions that passed. Correct the path of the mockup's base64 command in the credits file and the ignore line.
- [ ] Test: read the names from the `.glb` file's JSON chunk in Jest (`readFileSync`) and check that every name in the mapping exists in the model, that all 14 groups have a part, and that `adductors` gives `null`. Jest must not import the `.glb` as a module: mock `loadBodyModel` in component tests.
- [ ] Commit `Add the body model and its muscle names`

### Task 22: 3D body view with fallback

**Owner:** UI/UX

**Files:**
- Create: `src/ui/body/Body3D.tsx`, `src/ui/body/BodyMap.tsx`
- Modify: `src/modules/gym/widgets/MusclesWidget.tsx` (uses `BodyMap` instead of `FlatBody`)
- Test: `src/ui/__tests__/BodyMap.test.tsx`

**Produces:** `BodyMap(props: BodyViewProps)`; `Body3D(props: BodyViewProps & { onReady: () => void; onFail: (error: unknown) => void })`.

- [ ] `BodyMap` shows `FlatBody` until `onReady`, keeps it for good after `onFail`, and uses only `FlatBody` on web. It loads `Body3D` lazily, so `three` stays out of the app start. The whole of `onContextCreate` is in a `try` block that calls `onFail`; a missing WebGL2 context counts as a failure.
- [ ] `Body3D`: behaviour as in section 6 of the spec. The turn gesture starts only after a sideways movement and gives up on a vertical one, so the page scrolls; check the gesture API of the installed `react-native-gesture-handler` version (3.x) in its docs, and whether the root view it needs is already there. Draw on: level, selection, appearance or size change, and while turning. On unmount stop the running turn and dispose geometries, materials and renderer.
- [ ] Tests with a mocked `Body3D`: flat first, 3D after ready, flat after failure, the selection survives the switch.
- [ ] Commit `Add the rotatable body with the flat map as fallback`

### Task 23: Credit, documents and full check

**Owner:** Full-stack

- [ ] Add the model's credit to the gym manifest: "Muscle model: hoik-muscle-model, adapted from Z-Anatomy and BodyParts3D, © The Database Center for Life Science. CC BY-SA 4.0", linking to `https://creativecommons.org/licenses/by-sa/4.0/`. A second entry links to the model's source repository named in its credits file.
- [ ] `CLAUDE.md`, stack list: "`expo-gl` and `three` for the 3D muscle map, with `react-native-svg` for its flat fallback and the charts". Full check as in Task 12, step 2; compare the bundle size before and after and record it in the spec.
- [ ] Commit `Credit the muscle model and document the 3D body`

### Task 23b: Stage 3 phone check

**Owner:** UI/UX

- [ ] All limits of section 6 again in the finished screen, both appearances, reduce motion (Front and Back switch at once), TalkBack, a forced failure (throw at the start of `onContextCreate`) shows the flat map, and iOS.
