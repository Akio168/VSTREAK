# Food Photo Estimates Design

Date: 2026-12-28
Status: feature design approved; the screen mockup is still to be made and approved
Builds on: `2026-12-20-vstreak-mobile-design.md` (main design) and `2026-12-27-app-redesign-design.md` (appearance and dashboard). Section 12 lists the differences.

## 1. Scope

A new module, `food`, with its own tab. The user photographs a meal and gets an estimate of calories, protein, carbs and fat for each food, corrects it and saves it. The dashboard shows what was eaten today against the user's targets, next to the calories burned.

Not in this work: the chat assistant, barcode scanning, a food database, meals on past days, meal times other than now, weekly food charts, reminders, writing to Apple Health or Health Connect.

## 2. What the user can do

**Add a meal.** Take or pick a photo. Add up to three more photos (another angle, a label) and a typed note, such as "cooked in two spoons of oil". Press Estimate. Each food appears with name, portion, calories, protein, carbs and fat. Everything can be changed, removed or added to before Save.

**Type it by hand.** The same form without a photo or without an estimate. A name and calories are enough. Protein, carbs and fat may stay empty: empty means "not known" and is never shown or counted as zero silently.

**See today.** The Food tab lists today's meals with photo, foods and totals, and the day's total on top.

**Correct a saved meal.** Tapping a meal opens it with its photos. It can be edited in the same form or deleted.

**Set targets.** Daily calories and protein, both optional. "Suggest from my weight" fills in a starting point that the user can change before saving.

Correcting a saved meal is an addition to the approved design: without it, a mistyped number could only be fixed by deleting the meal and its photo. It is confirmed with the mockup.

## 3. Dashboard

The food module contributes one widget, `food-today`, through its manifest. Proposed order 15, between the week and the gym numbers; the mockup decides.

| Situation | Shown |
|---|---|
| Not loaded | "Loading…", never zeros |
| Targets set | calories and protein eaten, each with a bar and "of 2,200 kcal", and how much is left or over |
| One target set | a bar for that one, a plain total for the other |
| No targets | totals only, with a link to set targets |
| Nothing logged today | "No meals yet today" and an Add meal button |
| A food without protein | the known total and "Some foods have no protein value" |
| Any estimated food in the total | the word "estimated" beside the total |

Colour is never the only sign of being over a target.

**Calories burned today** stand beside the calories eaten, labelled "Burned in workouts". It is a separate number: it is not subtracted from the calories eaten and does not raise the target. States: a number marked approximate; "Add your bodyweight" when no workout can be estimated; "Some workouts are not counted" when only some can. With no workout today it reads 0 kcal, because nothing logged is a known zero here.

The gym's existing card "Calories" is a weekly number of calories burned. Next to food it would be misread, so it becomes "Burned this week".

### How the number crosses modules

Modules never import each other, and the food widget must not import the registry, which would be a circular import.

- A manifest may supply `BurnedToday`, a component that computes the number and hands it to its child function. It is a component and not a bare hook, because a hook chosen at run time breaks React's rules and is unsafe with the React Compiler, which this app uses.
- `createRegistry` accepts at most one supplier and throws on a second.
- The dashboard passes the supplier down through a core context. The food widget reads it with the core component `BurnedTodayValue`. An error in the gym calculation is caught by the food widget's own boundary.

## 4. Targets

Stored per user: `kcal_target` (800 to 10,000) and `protein_target_g` (10 to 500), both optional. Calorie targets under 800 are refused, because diets that low need medical supervision.

Suggestion from the latest bodyweight:
- calories: 30 kcal per kg, rounded to 50, kept within 1,500 to 3,500
- protein: 1.6 g per kg, rounded to 5, kept within 50 to 200

These are rules of thumb. The screen says "A rough starting point for keeping your weight. Not medical advice." Without a bodyweight the button is replaced by a link to Body stats. A suggestion is never saved by itself.

## 5. Data

Every table follows the project rules: `user_id` referencing `auth.users on delete cascade`, row-level security with `with check`, explicit grants, no delete grant, soft deletion, and ids made on the device.

| Table | Columns besides the common ones |
|---|---|
| `food_meals` | `eaten_at` (UTC), `local_date`, `note` (up to 500 characters) |
| `food_items` | `meal_id`, `position`, `name`, `portion` (text), `kcal`, `protein_g`, `carbs_g`, `fat_g`, `is_estimate` |
| `food_photos` | `meal_id`, `position` |
| `food_settings` | `user_id` as key, `kcal_target`, `protein_target_g`, `photo_consent_at` |
| `ai_usage` | `user_id`, `feature`, `day` (UTC), `used`; server only |

- **Units:** whole kilocalories and whole grams. More precision would be false for an estimate.
- **Ownership:** items and photos reference their meal by `(meal_id, user_id)`, so a row can never point at another user's meal.
- **Totals** are calculated in the app from the items. They are never stored and never taken from the model.
- **`is_estimate`** is true while the numbers are the model's. Changing any of the four numbers makes it false.
- **Photo path:** `<user_id>/<photo_id>.jpg` in the private bucket `food-photos`. It follows from the ids, so no path is stored. It is flat because storage listing is not recursive.

## 6. Photos

### Preparation, always on the phone

1. Resize so that the long edge is at most 1,280 px, and save as JPEG at quality 0.7 (about 0.2 to 0.4 MB). DeepSeek reduces images to about 1,300 x 1,300 pixels in total, so more would be wasted.
2. Remove metadata with `stripJpegMetadata`. The image library's documentation does not say what it does with metadata, so the app does not rely on it. The function keeps only what is needed to draw the picture and also drops anything behind the end of the image. If it cannot read the file, the photo is refused.

Only the prepared copy leaves the phone. The original in the photo library is not changed.

### Two separate uses

- **Estimating:** the photos go inside the request to the server function. They are not stored there, and nothing remains if the user leaves without saving.
- **Keeping:** photos are uploaded only when the meal is saved and only while `KEEP_PHOTOS` in the module's `config.ts` is true.

To stop keeping photos later, set `KEEP_PHOTOS` to false. Estimates still work; photos already stored stay visible and can be deleted with their meal. Removing the stored ones is then a separate, one-time job.

### Upload and deletion

Uploads go through the existing offline write queue as a second kind of write, `['write', 'file']`. It shares the queue's persistence, retries and sync indicator, but keeps its own order, so a slow photo never holds back other writes.

- **Upload:** the prepared file is copied to the app's documents folder, and the queue holds only its name, never the picture. The queue uploads it, then deletes the local copy. "Already exists" counts as success, so a repeat is harmless. The `food_photos` row is written with the meal like any other row. Until the upload is done, the app shows the local copy. If an upload fails for good, the meal is unaffected: this phone keeps showing its own copy, and other devices show "Photo not available".
- **Delete a meal:** the meal is soft-deleted through the queue. A cleanup then finds photo rows of deleted meals, removes their files through the Storage API (deleting them in SQL would leave the files behind), and only then marks the rows as deleted. It runs whenever the app is online and no write is waiting. Because it works from the database and not from a queued request, a removal that fails or is interrupted by signing out is made up for later.
- **Delete the account:** Supabase refuses to delete a user who owns stored files, and storage does not cascade. `delete-account` therefore removes everything under the user's folder first, and only then the user. If a file cannot be removed, the account is kept and the user is told to try again. **The new version must be live before the first photo can be uploaded**, or accounts with photos could not be deleted.
- **Sign out:** waiting uploads, their local copies and the image cache are cleared, like the rest of the user's cached data.

The bucket accepts only `image/jpeg` up to 2 MB. Policies allow a user to read, add and delete files in their own folder. There is no update policy: a photo is never overwritten. Photos are shown through signed links that expire after one hour; the image cache is keyed by path, so a photo already seen can be shown offline.

## 7. Estimating

### Request

`POST estimate-food` with the user's login token:

```json
{ "photos": ["<base64 JPEG>"], "note": "" }
```

```json
{ "items": [{ "name": "Fried rice", "portion": "1 plate, about 300 g", "kcal": 520, "proteinG": 13, "carbsG": 72, "fatG": 19 }], "remaining": 19 }
```

| Status | `error` | Shown to the user |
|---|---|---|
| 400 | `invalid_request` | "These photos could not be used. Try another photo." |
| 401 | `unauthorized` | "Sign in again to get an estimate." |
| 422 | `no_food` | "No food was found in the photo. Try another photo or enter it yourself." |
| 429 | `limit_reached` | "You have used today's estimates. You can still enter meals yourself." |
| 500, 502 | `unavailable` | "The estimate did not work. Try again or enter it yourself." |

After any failure the photos and the note stay in the form, and the fields for typing are open. Offline, Estimate is disabled with "You are offline. Enter the numbers yourself." The estimate is a plain call and never enters the write queue: a saved queue would store the pictures and send them later without the user asking.

### Order on the server

1. Identify the user from the token. A user id in the body is ignored.
2. Check the request: 1 to 4 photos, base64, real JPEG start, at most 1.5 MB each, note at most 500 characters. Links are never accepted, so the server cannot be made to fetch an address.
3. Count one use against the daily limit in a single atomic statement.
4. Call the model: at most 60 seconds and, by default, 2,000 output tokens. The app waits 75 seconds.
5. Check the answer and return it.

Nothing about the photos, the note or the answer is logged, only a short error code.

### Provider

DeepSeek `deepseek-flash` through its OpenAI-compatible API, checked against its documentation on 2026-12-28: it accepts base64 images in `image_url` blocks and supports JSON output. The documentation does not say that images and JSON output work together; that is the first thing tried once a key exists.

| Function secret | Default | Purpose |
|---|---|---|
| `MODEL_API_KEY` | none | required; without it the function answers `unavailable` |
| `MODEL_BASE_URL` | `https://api.deepseek.com` | provider |
| `MODEL_NAME` | `deepseek-flash` | model |
| `MODEL_EXTRA_BODY` | `{"thinking":{"type":"disabled"}}` | fields only this provider knows; set to `{}` for another one |
| `FOOD_DAILY_LIMIT` | `20` | estimates per user and day |
| `FOOD_MAX_TOKENS` | `2000` | longest answer; needs to be higher when the model thinks |

Changing provider or model means changing secrets. Neither the app nor the code changes. The model connection, the sign-in check and the usage counter are separate from the food code, so the assistant can use them later.

**Cost** at the peak price ($0.30 per million input tokens, $1.20 output, at most 1,024 tokens per image): roughly $0.001 for one photo and $0.002 for four. A user at the limit every day costs about $1 a month at most.

### Limit

20 estimates per user and UTC day by default. The day comes from the server clock, so changing the phone's time zone gives nothing extra. An attempt counts even if the model fails, because it may have been billed; a request refused in step 2 does not. The user can neither read nor write the counter.

The limit is per user, and sign-up is open to anyone who has the app. The balance on the provider account is therefore the real upper bound: keep it small, and turn off automatic top-up if the provider offers it.

## 8. Untrusted input and output

- The model gets no tools, no user data and no user identity. It only returns text, and that text is only parsed.
- The result is rebuilt from the six known fields. Unknown fields are dropped. Limits per food: 5,000 kcal and 500 g of each nutrient; at most 20 foods. One invalid food rejects the whole answer, because leaving it out would give a total that is too low.
- Names and portions are the one place where free text comes back. They are stripped of control and invisible characters, cut to 80 characters, and shown as plain text. They are never used as a link, a query or an instruction. When the assistant is built, it must treat stored names and notes as data.
- The note is passed as a quoted string, and the prompt says that notes and text in photos only describe food. This is a second layer. The guarantee comes from the points above: the worst a hostile note can do is produce wrong names and numbers, which the user sees before saving.

## 9. Privacy

The main design allows sharing health data only after an explicit opt-in. Before the first estimate the app shows, once:

> **Photos are sent to DeepSeek**
> To estimate a meal, its photos and your note are sent to DeepSeek, an AI provider in China. Location data is removed first. Avoid photos that show people or documents. The results are estimates and can be wrong.

"Agree and estimate" stores `photo_consent_at`. "Enter it myself" goes to the form. The choice can be withdrawn on the targets screen, where the text can be read again.

Found in DeepSeek's documents on 2026-12-28:
- The privacy policy says personal data is stored in China and kept for as long as the account exists, and mentions a right to opt out of training.
- The API terms (in force since 2026-04-29) say nothing about training on API inputs or about how long they are kept.
- The API terms require an app to tell its users how their data is processed, to have their consent or another legal basis, and to say that results are made by AI and may contain errors.

Whether the training opt-out covers API use is not clear from these documents. The owner looks for such a setting when creating the key. Before the app is offered to other people, it also needs a privacy policy.

## 10. Quality check

The estimate must be good enough before the screens are built on it. It is tested on 10 to 20 of the owner's own meals through the live function.

- Each meal has a known value: foods weighed and looked up, or a nutrition label. At least five should be home-cooked or mixed dishes, which are the hard cases.
- The photos stay in the git-ignored `.media/meals/`. They are prepared like in the app: 1,280 px and no metadata.

| Measure | Passes at |
|---|---|
| Valid answers | all but at most one |
| Main food named correctly, judged by the owner | at least 80% |
| Median error of calories | at most 30% |
| Meals more than 50% off in calories | at most 20% |
| Median error of protein | at most 35% |

If it fails: first allow the model to think, with `MODEL_EXTRA_BODY` set to `{"thinking":{"type":"enabled"},"reasoning_effort":"low"}` and `FOOD_MAX_TOKENS` to `8000`, because thinking counts towards the limit; then adjust the prompt; then try another provider. Thinking is slower and costs more, so time and cost are measured again. Each run is recorded in this document. If nothing passes, the owner decides whether to continue. A pass on so few meals shows that the feature is useful, not that it is accurate; the "estimated" label stays in any case.

Also recorded: the time per estimate (expected under 15 seconds) and the result of one photo with written instructions in it, and one photo without food.

## 11. Testing

| What | How | Needs |
|---|---|---|
| Totals, targets, form checks, mapping, burned today, metadata removal | Jest | nothing |
| Request and answer checks, limit order, provider errors | Jest, with a fake model | nothing |
| Hooks and queue: order, retry, replay after restart, sign-out | Jest | nothing |
| Screens and widget states | Jest component tests | approved mockup |
| Policies, grants, limit counter, storage policies | SQL tests | the hosted database, or Docker, which is not running on the development machine |
| `index.ts` of both functions | only once deployed | hosted project |
| Images with JSON output, quality, speed, cost | live | key and deployed function |
| Camera, picker, orientation, location removal | phone | real device |

Without Docker the database rules are unproven until the SQL tests run on the hosted project, in transactions that are rolled back. The phone check adds a second account.

## 12. Differences from earlier designs

- **Edge Function per feature.** The main design speaks of one function for all model calls. Estimates have their own function, and what is shared is the connection code. The assistant's needs (conversation, tools) are different.
- **The write queue also handles files.** Until now it only wrote rows.
- **The manifest has a new optional field,** `BurnedToday`.
- **The dashboard** shows a daily number of calories burned besides the weekly one.
