# Money Module Design

Date: 2026-12-28
Status: draft. The gaps in the mockup (section 3) must be drawn and approved before any screen is built.
Builds on: `2026-12-20-vstreak-mobile-design.md` (main design) and `docs/design/ink-modules-mockup.html` (the Money phone is the constant `money2`; `money` and `bank` in that file are earlier drafts that are not drawn on the page). Section 12 lists the differences.

## 1. Scope

A new module, `money`, with its own tab: expenses and income entered by hand, one monthly budget, and the charts of the mockup. A price added to a logged meal becomes an expense.

| Phase | Content | Waits for |
|---|---|---|
| 1 (this plan) | Everything above | mockup approval, one hosted migration |
| 2 | Statement import | section 9 |
| 3 | Bank connection | section 10, unconfirmed |

Not in phase 1: accounts and balances, repeating entries, custom categories, receipts, currency conversion, a Money card on Today (it belongs to the combined Today, section 11).

## 2. What the user can do

- **Add an entry.** Expense or income, amount first, then category. Title and date are optional; the date starts at today. A date can go back to the first day of the 12 months the app loads (section 5); earlier and future dates are refused with a message, because such an entry could not be seen again.
- **Correct or delete an entry**, from the Money screen or the full list.
- **Set, change or remove the monthly budget.**
- **Choose the currency** in Settings. It starts as SGD.
- **Add a price to a meal** when logging or editing it.

## 3. Money screen

A segmented control (Month, 6 months, Year) sets the period. "Year" is the last 12 months, this one included.

| Part | Month | 6 months and Year |
|---|---|---|
| Top card | Left to spend; Earned, Spent, Budget | Earned minus spent; Earned, Spent |
| Earned and spent | paired bars, last 6 months | paired bars, 6 or 12 months |
| This month's pace | yes, when a budget is set | hidden |
| Where it went | expenses by category | same, for the period |
| Recent | newest 5 entries, "All" opens the list of the last 12 months | same |

"Recent" and an Add button are missing from the drawn Money phone; without them an entry can be neither made nor corrected. The mockup's **Accounts** section is left out until phase 2 or 3 gives it something to show.

**Calculations**
- Left = budget − spent. Income does not raise it. Over budget reads "Over by S$20", in words as well as colour.
- Pace = `floor(budget × day / days in month) − spent`: at or above zero "S$20 under pace", below "S$20 over pace". The solid line is spending added up day by day to today; the dashed line runs from zero to the budget at month end. Its scale starts at zero and covers the whole month. The mockup's sample figure (204) does not follow from this formula and is only a sample.
- Category bars are relative to the largest category.
- Minor units are shown only when they are not zero: S$9, S$9.50.

**Colour.** One new token, `money`: dark `#35D07F`, light `#12804A`. Calculated contrast on a card is 9.0 and 5.0, and on the bar track 7.8 and 4.2. Against the grey bar beside it, it is only 1.4 and 1.3, so paired bars need a gap, a fixed order (earned left) and a text legend; colour alone cannot separate them. The mockup uses green for earned in one chart and for spent everywhere else, while a colour must keep one meaning. Proposed: green is spending everywhere, earned is neutral. Decided with the mockup.

**States to draw:** nothing logged, no budget, over budget, income only, loading ("Loading…", never zeros), failed with retry, offline with waiting entries, entries in another currency, largest text size. **Screens to draw:** add and edit entry, all entries, budget, currency, and the price field on the meal form and meal page.

## 4. Amounts and currency

- An amount is a positive whole number of minor units. `kind` says whether it is an expense or income.
- The number of minor digits depends on the currency (JPY 0, SGD 2, KWD 3). It comes from a fixed list in the app with code, name, symbol and digits.
- Typed amounts are read from the text, never through a decimal number. The last separator is the decimal point if no more digits follow it than the currency has; otherwise groups of three are thousands. "1,200" is S$1,200. "12.5" is S$12.50. "12.5" in JPY is refused. The Save button repeats the amount that was read.
- **The currency is a profile setting**, default `SGD`. Each entry stores its own currency code, so changing the setting never changes what an old entry means.
- Amounts in different currencies are never added. The screen counts entries in the chosen currency and says how many others are not counted; the list shows each in its own currency. There is one budget per currency, so switching back brings the old one back.

## 5. Data

Common rules as in every module: `user_id` referencing `auth.users on delete cascade`, row-level security using `with check`, explicit grants without delete, soft deletion, ids made on the device.

**`profiles`** gains `currency text not null default 'SGD' check (currency ~ '^[A-Z]{3}$')`.

**`money_entries`**

| Column | Rule |
|---|---|
| `id`, `user_id` | as usual |
| `kind` | `expense` or `income` |
| `amount_minor` | `bigint`, 1 to 999,999,999,999 (exact in JavaScript) |
| `currency` | three capital letters |
| `category` | `^[a-z_]{1,30}$`; the list lives in the app, and an unknown one is shown as Other |
| `title` | up to 80 characters, may be empty; the category name is shown then |
| `local_date` | the day it counts for |
| `logged_at` | UTC time it was entered; orders entries within a day |
| `source` | `manual`, `meal`, `assistant` or `import` |
| `created_at`, `updated_at`, `deleted_at` | as usual |

Index on `(user_id, local_date)`.

**`money_budgets`**: primary key `(user_id, currency)`, `monthly_minor bigint` null or 1 to 999,999,999,999, timestamps. Null means no budget. It applies to every month; past budgets are not kept, and no past month is compared with one.

Categories. Expense: food, transport, health, home, shopping, fun, bills, study, other. Income: salary, allowance, gift, refund, other.

Totals are calculated in the app. The app loads the current month and the 11 before it, page by page.

Every upsert names `deleted_at`, null for a live row. An upsert leaves out columns it does not name, so otherwise Undo, or adding a price again after removing it, would leave the row deleted.

## 6. Meal price

Modules never import each other, so this follows `BurnedToday`: a contract in `src/core`, a supplier in the money manifest, at most one supplier, and a provider. The provider wraps the tabs layout, because the food screens need it and the one for `BurnedToday` covers only the dashboard.

- **One price per meal, stored only as the expense.** The expense uses the **meal's id as its own id**, with `source` `meal` and category `food`. A retry or a later change therefore always reaches the same row, and nothing is stored twice.
- A first price, also one added again after clearing, creates the entry: title from the foods' names, cut to 80 characters, and the meal's date. Changing an existing price changes only the amount, so a title, category or date corrected in Money stays.
- The field starts from the saved expense. While that is loading it is disabled, not empty. Only a changed price is written, so saving a meal can never erase one unseen.
- Emptying the field removes the expense. Changing a price keeps the expense's own currency.
- Deleting the meal keeps the expense, because the money was spent; the question before deleting says so. (Proposed; owner decides.)
- In Money the entry says "From your meal log" and is edited like any other.
- "What should I eat?" never copies a price. If no module supplies the contract, the field is not shown.

## 7. Functions for the assistant

`src/modules/money/api.ts` holds plain typed functions without React or network access. The screens' hooks use the same ones, so the assistant cannot follow other rules than the screens.

- **Read:** `getSpendingSummary`, `listEntries`
- **Act:** `logEntry`, `editEntry`, `deleteEntry`, `setBudget`

An action checks its input and returns either a message or the entry, the writes to queue, and the writes that undo them. The assistant tools `get_spending_summary` and `log_expense` of the main design will wrap these. Its entries carry `source` `assistant`. Adding runs at once with Undo; editing, deleting and changing the budget ask first. No tool registry is built now; the assistant design decides its form and whether tools run on the phone or the server.

## 8. Privacy, errors, testing

- Entries are readable only by their owner and go to no third party in phase 1. Amounts and titles are never logged.
- Saving works offline through the existing queue. A failed load keeps cached entries on screen and says so.
- Jest: amount reading and formatting for 0, 2 and 3 digits, month ends and leap years, totals, pace, mixed currencies, mapping, actions with undo, hooks, screens, meal link.
- SQL: ownership, grants, limits, both tables. Unproven until run on the hosted project, as with food.
- Phone: both appearances, largest text, keyboard, offline entry and later sync.

## 9. Phase 2: statement import

Aimed at DBS and OCBC. **Their export formats are not known here and are not assumed.** The design starts from the owner's own files.

Needs:
1. From the owner: one export from each bank in every format it offers. Account numbers and names should be blanked before sharing; the files are never committed.
2. The package `expo-document-picker` (`~58.0.5` for SDK 58, included in Expo Go). **Owner approval before download.** `expo-file-system`, already installed, reads the file.
3. A choice after seeing the files: CSV is read on the phone. PDF needs a parser or a model, which may send bank data to a server, so it is only considered if CSV is not available, with its own approval.
4. A migration with a fingerprint per imported entry, so importing overlapping files does not count twice.

Flow: pick a file, see every row with its reading and suggested category, correct or skip rows, then save. Nothing is saved before that. Transfers between own accounts and card payments must be recognisable, or spending counts twice. Imported meals can also duplicate priced ones; the preview marks likely pairs.

## 10. Phase 3: bank connection (unconfirmed)

Singapore, DBS and OCBC. Whether a personal app can get read access to these accounts, through which provider, at what price and under which contract, is **not researched and not confirmed**. Research comes first and may end in "not possible"; import then remains the way.

If it goes ahead it needs: a provider chosen by the owner, sign-in on the bank's own page, tokens held only on the server, account tables, Edge Functions, disconnect and delete, and a security review. The app never asks for or stores a bank password and has read access only.

## 11. The rest of the mockup, in order

Each gets its own spec, plan and approved mockup.

| Order | What | Needs |
|---|---|---|
| 1 | **Tasks**: week and month calendar, missed and move, repeats, reminders, XP and streaks | `expo-notifications` (`~58.1.12`; local reminders work in Expo Go) and `expo-calendar` (`~58.0.8`; **not supported in Expo Go**, so showing the phone calendar needs a development build). Hosted migration for tasks, completions and the XP ledger. A contract through core so a finished workout ticks "Pull day". Tasks and reminders can ship first, the phone calendar after. |
| 2 | **Assistant**: text first, then actions with Undo | The function files of section 7 for gym, food and tasks. A new Edge Function, hosted migration for conversations if they are kept, a daily limit (`ai_usage` exists). Credit at the model provider and a cost measurement before wider use. A notice about which data is sent. No new package for text; voice and push nudges come later and need more. |
| 3 | **Combined Today**: calories, protein, spending and tasks in one card, muscles, up next | Money and Tasks finished. A contract for modules to supply lines and "up next" rows, replacing separate cards. A definition of the daily spending figure: the mockup's "of RM 40 today" has none. No package, no hosted change. |

The order follows the dependencies: the assistant is only useful once it can read and change the modules, and Today shows what they supply.

## 12. Differences from earlier designs

- The main design's Finance module is called **Money**, in the app and in code.
- One table `money_entries` for expenses and income replaces `expenses` and `expense_categories`; categories are a list in the app.
- Currency is a profile field, like the weight unit.
- The manifest gains an optional `MealExpense`.
- Accounts are left out of phase 1, unlike in the mockup.

## 13. Decisions for the owner

1. The completed mockup, including Recent, the Add button and no Accounts for now.
2. Green for spending or for earned (section 3).
3. Whether deleting a meal keeps its expense (proposed: yes).
4. The category lists (section 5).
5. The hosted migration, when it is ready.
6. Later: sample statements and the file picker; whether to research bank access; a development build for the phone calendar; model credit; the daily spending figure.
