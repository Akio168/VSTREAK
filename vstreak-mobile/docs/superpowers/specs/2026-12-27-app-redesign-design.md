# App Redesign Design: Appearance, Gym Tab, Dashboard, Muscle Map

Date: 2026-12-27
Status: approved; Stages 1 to 3 are built; the Stage 3 phone check of the finished screen is still to be done
Builds on: `2026-12-20-vstreak-mobile-design.md` (main design), `2026-12-21-gym-module-design.md` and `2026-12-21-gym-plan-b-design.md`. Where this document differs from them, this document wins; section 9 lists the differences.

Approved mockups:
- `docs/design/gym-mockup.html` (Gym tab and exercise page)
- `docs/design/dashboard-summary.html` (Summary dashboard with the 3D body)

## 1. Scope

| Stage | Result | Usable on its own because |
|---|---|---|
| 1 | Light and dark appearance, and the new Gym tab with exercise demos | the Dashboard tab keeps its current content, restyled |
| 2 | The Summary dashboard with a flat muscle map | the flat map is a finished feature, not a placeholder |
| 3 | The rotatable 3D body | the flat map stays as the fallback, so a failed 3D test costs nothing |

Every stage is checked on an Android phone in Expo Go (SDK 58) and must also work on iOS.

Not in this work: the strength view of the muscle map, an appearance switch inside the app, native tabs, rearrangeable widgets, exercise videos, haptics, and any database change.

## 2. Appearance

The app follows the system setting. There is no switch in Settings.

- `userInterfaceStyle` becomes `automatic`. `expo-system-ui`, which Android needs for this in installed builds, is already a dependency. The Expo docs do not say whether Expo Go honours the setting, so this is the first thing checked on the phone.
- `useTheme()` in `src/ui/theme.ts` reads React Native's `useColorScheme()` and returns the palette. No provider is needed. An unknown setting counts as dark.
- `createStyles()` builds one style sheet per appearance and returns a hook. Static style sheets with colours in them cannot follow the setting, so all of them are converted. The old `theme.colors` object is deleted at the end of the conversion, so the type check finds anything missed.
- Headers, the tab bar, the status bar, the navigation theme and the charts use the same palette. The splash screen has its own dark-appearance background (`#000000`); in the light appearance it stays at the earlier navy (`#0B0F1A`). Expo Go does not show the splash screen, so it can only be checked in an installed build.

### Colours

Taken from the mockups. Four values are changed because the mockup value missed 4.5:1 text contrast or was missing:

| Token | Dark | Light | Use |
|---|---|---|---|
| background | `#000000` | `#F2F2F7` | screen |
| card | `#1C1C1E` | `#FFFFFF` | cards and lists |
| fill | `#2C2C2E` | `#E9E9EE` | secondary buttons, chips, search, tracks |
| text | `#FFFFFF` | `#000000` | |
| textMuted | `#98989F` | `#636366` (mockup `#6C6C70`, 4.3:1 on fill) | |
| separator | `#38383A` | `#D8D8DC` | |
| tint | `#9D85FF` | `#5B3DD6` | links, icons, chart lines |
| tintFill | `#7450F5` (mockup `#7C5CFF`, 4.35:1 under white) | `#6344E0` | primary buttons, selected chips |
| danger | `#FF6961` (new) | `#C4000F` (new) | destructive text |
| demoBackground / demoText | `#D5EFFA` / `#4A5A63` | same | demo frame; it matches the images' own backdrop |
| heat 0 to 4 | `#2C2C2E` `#5C2B29` `#96302A` `#D03A31` `#FF5A4F` | `#E5E5EA` `#FFD2CE` `#FF968E` `#F2483D` `#B80F12` | muscle intensity |

The low heat levels are close to the card colour by design. The number of sets is always written next to the bar, so colour is never the only signal.

### Type and controls

Large title 34 bold, title 28 bold, section heading 20 bold, headline 17 semibold, body 17, label 15 semibold, footnote 13, caption 12, and a tabular number style of 28 semibold. System font. Text scales with the system size. Controls are at least 44 pt high. Lists are grouped cards with hairline separators and a chevron on rows that navigate. The earlier glass look and outlined cards go away.

## 3. Exercise demos

### Licence

The images are from the RepDB free tier (`https://github.com/RepDB/exercise-dataset`, `LICENSE-DATA.md` v1.0, read on 2026-12-27). It allows personal and commercial use inside apps with a visible link reading "Exercise data by RepDB (repdb.co)". It forbids republishing the images as a dataset and using them with generative models. The looping clips that RepDB offers as paid previews are for evaluation only and must not be used: only the start and peak stills are bundled.

Therefore the images are never committed to this public repository and never placed in an open bucket.

The credit is shown at the foot of the Gym list, on every exercise page that has a demo, and in Settings.

### Coverage

65 exercises have a start and a peak still (130 WebP files, 512 px, 2.8 MB). Their slugs were compared with the 66 slugs in the seed migration: every demo matches a seeded exercise, and only `cable-woodchop` has none. It and all custom exercises show "No demo" in the list and "No demo yet" on their page, in the same frame, so nothing shifts.

### Building without the images

A fresh clone has no images and must still build, type-check and pass its tests.

1. `src/modules/gym/demos/demoAssets.ts` is committed and exports an empty map.
2. `scripts/import-exercise-demos.mjs` copies the stills to the git-ignored `assets/exercise-demos/` and writes an `index.js` there with one `require` per image. It reads the seed migration and takes only complete start and peak pairs of known slugs.
3. `metro.config.js` redirects the import of the empty map to that `index.js` when the file exists.

Tests and the type checker do not use Metro, so they always see the empty map and behave the same on every machine. This was tried with an Android export on SDK 58: with the index file the images were bundled, without it the export succeeded with none.

Alternatives rejected: `require.context` is a Metro feature that Jest does not have; downloading from storage needs an access-controlled bucket and a network connection.

Limits to remember: Metro must be restarted after the first import, and a cloud build that follows `.gitignore` would silently leave the images out. Before the first cloud build, add an `.easignore` that keeps the folder and check the result.

### Animation

The peak image lies over the start image and fades in and out over 2.4 seconds: start is held for 35% of the cycle, the fade takes 15%, peak is held for 35%, and the fade back takes 15%. It uses React Native's `Animated` with the native driver.

- **Pause** freezes the picture where it is. **Play** finishes the interrupted cycle, so it never jumps.
- It stops when the screen is not in focus.
- With the system's reduce motion setting on, nothing moves. The button reads "Show peak" or "Show start" and switches at once. The mockup only hid the animation, which would have made the peak position unreachable.

## 4. Gym tab

### List

From top to bottom: title; today's line; Start workout and Log a set, or the active workout card; History, Progress and Body stats; Recent; PRs this week; Exercises with search, equipment chips and the list; the credit.

Rows show the start still, the name and the two most involved muscles. Tapping a row opens the exercise page.

- Search matches the name or the equipment, as today. Chips: All, Free weights, Machines, Cables, Bodyweight. A chip "Other" appears only if the user has a custom exercise of that type. Search and chip combine.
- The list is a `FlatList`, not 66 rows in a scroll view.

### Where the existing features go

The mockup does not show all of today's features, and all of them stay. These placements are additions to the approved design and are to be looked at in the Stage 1 phone check:

| Existing feature | Place |
|---|---|
| Today's sets and exercises | a muted line under the title |
| Active workout card, timer, Finish, discard question, automatic close | replaces the two buttons, as today |
| Recent exercises (tap to log, Details to open) | "Recent" list above Exercises, hidden when empty |
| PRs this week | a row with the count that opens to show them |
| Add custom exercise | an Add button beside the Exercises heading |
| The library as exercise picker for logging | stays at `/gym/library`, with the same rows; tapping goes to the log screen |
| Edit, Archive, the Archived label | bottom of the exercise page, and under its title |
| Rep-max table | "Rep maxes" row on the exercise page that opens to show it |
| Trend chart | on the exercise page, between Records and Recent sets |

After archiving, the app returns to the Gym tab instead of the picker.

### Exercise page

Demo; name; muscle tags, most involved first; Log a set; Records; trend chart; Recent sets; Edit and Archive for custom exercises; credit if there is a demo.

Records shows "Est. 1RM" and "Heaviest set" for weighted exercises, and "Best reps" (plus "Heaviest set" if weight was ever added) for bodyweight ones. The heaviest set is the working set with the most weight; more reps break a tie. A record without data is left out. Recent sets shows the last ten with "Today", "Yesterday", a weekday within the last week, or a date.

### Data

List rows, tags and the Stage 2 map need the muscle regions of every exercise. A new query loads all of `exercise_regions` at once and stays in the offline cache. Creating or editing a custom exercise updates that cache too. The existing policies and grants already cover this read, so **Stages 1 to 3 need no migration and no server work.**

## 5. Dashboard

### Module contract

One widget per module is not enough for this design. The manifest's `DashboardWidget` and `widgetOrder` are replaced by a list:

```ts
export type ModuleWidget = { id: string; order: number; title: string; Component: ComponentType };
// ModuleManifest: widgets?: readonly ModuleWidget[]; credits?: readonly ModuleCredit[]
```

The dashboard sorts the widgets of all modules by `order` and gives each its own error boundary. `title` is what the boundary shows on failure. The core draws only the date, the "Summary" title and the sync state, and never imports a module. Orders leave gaps so that other trackers can place widgets in between.

| Order | Gym widget | Content |
|---|---|---|
| 10 | Week | Monday to Sunday; trained days filled, today outlined; tapping a day shows its details |
| 20 | Numbers | calories this week (approximate) and working sets this week |
| 30 | Workout | Start workout, or the active workout card |
| 40 | Muscles | body map, legend, "Intensity by muscle" list |
| 50 | Records | This week or All-time best |

Logging a set or finishing a workout from the dashboard opens the gym screens with the Gym list below them, so Done and Back always lead to the Gym list.

The day's detail is the two hardest muscle groups, working sets, duration, and the exercises with a record. The mockup's names such as "Push" are not stored anywhere, so muscle groups take their place.

### Intensity

Red means this week's training intensity. The week runs Monday to Sunday in the profile time zone.

For each working set in the week, each muscle group gets the weight of its most involved region in that exercise (1.0 for the main muscle, 0.2 to 0.7 for helpers). Warm-ups do not count. The sum is a number of sets, rounded to one decimal:

| Sets | 0 | under 5 | 5 to under 9 | 9 to under 13 | 13 or more |
|---|---|---|---|---|---|
| Level | 0 | 1 | 2 | 3 | 4 |

These limits match the mockup's sample numbers. They are fixed rather than relative, so one light set early in the week does not turn a muscle deep red. Sets are used instead of kilograms because bodyweight exercises carry no weight and a leg press would drown out a lateral raise. A note under the list says that helper muscles count for part of a set.

The calculation is a pure function on the phone and works offline.

### Muscle groups

The database has 16 regions. The mockup had 12 groups, including "Traps", for which there is no data (shrugs count as upper back), and "Back" for three separate regions. The app shows 14 groups, so that each colour stands for something that was measured:

| Group | Regions | Flat map | 3D model parts |
|---|---|---|---|
| Chest | chest | front | pec_major_upper, pec_major_lower |
| Shoulders | front, side and rear delts | front and back | anterior_delt, lateral_delt, posterior_delt, rotator_cuff |
| Upper back | upper_back | the mockup's traps shapes, front and back | upper_traps, mid_traps, lower_traps, rhomboids |
| Lats | lats | the mockup's back shape | upper_lats, lower_lats, teres_major |
| Lower back | lower_back | the mockup's grey shape above the glutes | erector_spinae |
| Biceps | biceps | front | biceps, brachialis |
| Triceps | triceps | back | triceps_long, triceps_lateral, triceps_medial |
| Forearms | forearms | front and back | forearm_flexors, forearm_extensors, brachioradialis |
| Abs | abs | front | rectus_abdominis, transverse_abdominis, serratus_anterior |
| Obliques | obliques | the mockup's grey shape beside the abs | obliques |
| Glutes | glutes | back | glute_max, glute_med |
| Quads | quads | front | vastus_group, rectus_femoris |
| Hamstrings | hamstrings | back | lateral_hamstrings, medial_hamstrings |
| Calves | calves | front and back | gastrocnemius, soleus, tibialis_anterior, fibularis |

All other model parts (adductors, hip flexors and rotators, neck, hands, feet, bones, tendons, skin) stay neutral.

### Map and list

The front and back figures are always visible. "Intensity by muscle" opens a list of all groups, hardest first, each with a bar and its number of sets. Bars are relative to the hardest group; colours follow the levels. Tapping a group in the list or on the figure highlights it and dims the others; tapping again clears it. The figure is one element for screen readers with a spoken summary, because the list gives the same information in an accessible form.

### Records

- **This week:** one row per exercise. If the week has an estimated 1RM record, the best one is shown; otherwise the latest rep record. First logs are baselines, not records, as today.
- **All-time best:** one row per exercise that is not archived: the set with the best estimated 1RM, or the most reps without added weight for bodyweight exercises. If no set qualifies (only sets above 12 reps, or a bodyweight exercise always done with added weight), the heaviest set is shown. Baselines count here. Sorted by estimated 1RM, then reps. The first five are shown, with "Show all".
- A row opens to show the exercise's trend chart, using the existing chart component.

### States

| Situation | Shown |
|---|---|
| Data not loaded | "Loading…" in the widget, never zeros |
| No sets this week | neutral body and "No sets yet this week" in place of the hardest and untrained summary |
| No bodyweight on file | "Add your bodyweight" with a link to Body stats in place of the calories number |
| Some workouts without bodyweight | the known total, with the note "Some workouts are not counted" |
| No records this week | "No PRs yet this week." |
| No records at all | "Log your first set to see your bests." |

## 6. 3D body

### Architecture change

The main design draws the muscle map with `react-native-svg`. A body that can be turned is not possible with it. From Stage 3 the map has two renderers behind one interface:

- **3D:** `expo-gl` (included in Expo Go) with plain `three`. `expo-three` is not used: it adds loaders for images and assets that this untextured model does not need.
- **Flat:** the Stage 2 figure in `react-native-svg`. It is shown while the model loads, if 3D fails, if the device has no WebGL2, and always on web.

Both take the same muscle levels and the same selection, so nothing in the gym module depends on which one is showing. `react-native-svg` also stays for the charts.

### Model

`muscles.glb`: 1.9 MB, 46 meshes, about 81,600 triangles, no textures and no compression extensions, so no decoder is needed. It is licensed CC BY-SA 4.0, may be committed, and keeps its credit file. Settings shows the credit and a link to the licence. It moves from `docs/design/model/` to `assets/models/`.

### Test first

`expo-gl` leaves out several WebGL2 calls, and no source confirms `three` on SDK 58 on Android. Stage 3 therefore begins with a throwaway test on the phone. It starts with `three` 0.170.0, the version the mockup uses, and passes only if all of these hold on the owner's Android phone:

| Check | Limit |
|---|---|
| The body appears, lit and coloured, with no red screen or native crash | must |
| First picture after opening the screen | under 3 s |
| Turning with a finger | no visible stutter; average frame under 33 ms |
| Finding the tapped muscle | under 150 ms |
| Switching tabs 20 times and returning from the background 5 times | no crash, no black view |
| Changing the appearance | colours update without a reload |
| Vertical scrolling that starts on the body | the page scrolls |

The results are written into this document. If it fails, Stage 3 stops there and the flat map remains.

### Behaviour

Drag sideways to turn, tap a muscle to select it, Front and Back buttons with a short turn (instant with reduce motion). A frame is drawn only when something changes. `three` is loaded only when the view first appears, so it does not slow the app start. An error inside the graphics callback is not caught by React's error boundaries, so the view reports it itself and switches to the flat map.

**Test result (2026-12-27, passed):** Redmi 23124RA7EO, Android 15, Expo Go 58.0.7, expo-gl 58.0.4, three 0.170.0, production bundle. First picture 1.45 s; turning 16.9 ms per frame (merged parts, 46 draw calls; 24 ms unmerged); tap 8 ms median, 19 ms worst, by colour-ID render (raycast failed at about 220 ms); 20 tab switches passed. Background return and appearance passed on the development bundle. Turning feel, tap accuracy, scrolling from the body and the system appearance toggle are not yet confirmed by hand. iOS is untested.

**Bundle size (2026-12-28).** Production `expo export` with the exercise images imported, before Stage 3 (`29bbe5d`) and with it. Sizes are in MB of 1,000,000 bytes. Both were measured with the same installed packages.

| | JavaScript bundle before | after | Whole export before | after |
|---|---|---|---|---|
| Android | 4.68 | 7.10 | 12.28 | 16.69 |
| iOS | 4.34 | 6.90 | 10.95 | 15.51 |

The model itself is 1.99 MB of the growth; most of the rest is JavaScript, added for the 3D view. `three` is loaded lazily but is still part of the one bundle.

Needed by the build: set `navigator.userAgent` before `GLTFLoader` parses; merge each part's meshes; find the tapped muscle by a warmed-up colour-ID render; on every tab return the graphics context is new, so show the flat map again until it is ready and dispose of the old scene; pan and tap gestures run on the JavaScript thread.

## 7. Credits

Settings gets a "Credits" list. Modules supply their entries through the manifest, so the core does not know about RepDB. The muscle model's entries belong to the gym module: the credit with a link to the licence, and a link to the model's source.

## 8. Testing

- Unit tests: palette contrast, theme selection, demo lookup, region map, filters, heaviest set, day labels, muscle intensity (limits, week ends, warm-ups, grouping), records, week days and week numbers.
- Component tests: demo view (pause, reduce motion, empty), Gym list, picker, exercise page, dashboard with several widgets and one failing, muscle selection, records switch.
- All tests pass with no images present.
- The 3D view is not unit-tested beyond its fallback and its name mapping; the phone checks cover it.
- On the phone after each stage: both appearances, largest text size, reduce motion, screen reader on the changed screens, offline use.

## 9. Differences from earlier designs

- Main design section 5: the default view is this week's intensity, not strength. Strength is a later project. The calculation runs on the phone, not in a Postgres function, so it works offline and needs no server. It counts weighted sets, not kilograms, over the calendar week, not the last 7 days.
- Main design section 5: the figure is no longer only `react-native-svg` (section 6 above).
- Main design section 6: a module contributes a list of widgets, not one.
- Main design and `CLAUDE.md`: dark-only glass look replaced by light and dark iOS-standard styling.
- Gym design: tapping an exercise in the Gym tab opens its page; only the picker goes straight to logging.
