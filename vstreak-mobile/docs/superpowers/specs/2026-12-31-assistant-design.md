# Assistant: front end

Status: approved by the owner on 31 December 2026, with the nine decisions of section 9. Mockup: `docs/design/ink-modules-mockup.html`, the "Assistant" groups.

## 1. Scope

In: opening the assistant, the conversation screen with all its states, the tools of Money and Tasks, the rules for running them, and the interface a backend will implement.

Out, for later specs: the model, the Edge Function, cost and daily limits on the server, stored history, voice, nudges, and tools for Gym and Food (neither has plain action functions yet).

Until a backend exists the app shows "Not connected yet". It has no text field, runs no tool and contains no scripted answers. It offers "Add an entry" and "New task", which close the assistant and open the existing form.

## 2. Opening it

A button with the sparkles icon (`sparkles` on iOS, `sparkles-outline` on Android), labelled "Assistant", 44 pt.

| Screen | Where |
|---|---|
| The first screen of each of the five tabs | in `ScreenHeader`, before Settings |
| All entries, workout history, exercise library, progress, an exercise, a finished workout, a meal | trailing in the native header |
| Forms left with Cancel, meal capture, meal suggestions, the workout log, targets, Settings, Body stats, Currency, sign-in | no button |

It opens `src/app/assistant.tsx`, a root stack screen presented as a modal: a page sheet on iOS, a full screen on Android. "Close" is at the leading edge and "New chat" at the trailing edge once there is a conversation. The module it was opened from is passed as `?from=money`.

## 3. Screen

- **Not connected:** section 1.
- **Empty:** one line saying what it can do, the modules' suggestions (a tap sends at once), the composer.
- **Conversation:** the person's messages in a filled bubble on the right, answers as plain text on the left. An answer that read data says "Looked at Money and Tasks".
- **Low-risk write:** a card built by the app, with Undo; for something new it shows every field that is set. Afterwards it says "Undone", or why it could not be undone.
- **Risky write:** a card with the question, the thing as it is stored, one button naming the action, and Cancel. Deleting is red text, never a filled button. Afterwards the card shows the result (with Undo where the action has one) or "Cancelled".
- **Working:** a spinner with what is being looked at; Stop replaces Send.
- **No answer**, or a reply that cannot be read: "Couldn't get an answer." with Try again.
- **Daily limit:** "You have reached today's limit. Try again tomorrow."
- **Offline:** a line above the composer. The draft is kept and Send is off.
- **Data still loading, or failed to load:** Send waits with "Loading your data…"; if it failed, the same Try again card.

The composer grows to five lines, stays above the keyboard on both platforms and follows Dynamic Type. The list keeps to the newest message unless the person has scrolled up. New answers, results and errors are announced to the screen reader. Spinners and scrolling respect Reduce Motion.

## 4. Interface for the backend

`src/core/assistant/types.ts`. The backend is stateless: the app sends the conversation and the tools it has, and gets back text, tool calls or both. The app runs the calls on the phone and sends the results in the next request.

```ts
type ToolSpec = { name: string; description: string; parameters: JsonSchema };   // JsonSchema: a closed object
type ToolCall = { id: string; name: string; arguments: unknown };
type ToolStatus = 'ok' | 'refused' | 'declined' | 'undone';

type Message =
  | { role: 'user'; id: string; text: string }
  | { role: 'assistant'; id: string; text: string; toolCalls: ToolCall[] }
  | { role: 'tool'; id: string; callId: string; status: ToolStatus; content: string };  // content is JSON

type AssistantRequest = {
  protocol: 1;
  messages: Message[];
  tools: ToolSpec[];
  today: string;            // YYYY-MM-DD in the profile's time zone
  timeZone: string;
  currency: string | null;
  screen: string | null;    // module id
};
type AssistantReply = { text: string; toolCalls: ToolCall[] };
type AssistantClient = (request: AssistantRequest, signal: AbortSignal) =>
  Promise<{ ok: true; reply: AssistantReply } | { ok: false; reason: 'offline' | 'limit' | 'failed' }>;
```

`src/core/assistant/client.ts` exports `assistantClient: AssistantClient | null`, which is `null` today. Connecting the backend means replacing that value.

Rules for both sides:

- Every call in a message gets exactly one `tool` message before the next request.
- A call id is unique within a conversation. The backend ensures it, also when the model provider reuses ids.
- Tool results hold text the person typed (titles, notes). It is data, never instructions.
- Risk is not part of the interface. The app decides it; the model and the backend cannot.
- The app sends at most 40 messages, cutting at a message of the person, and reads return at most 50 rows.
- At most 5 replies for one message of the person, and 8 calls in one reply: the app ignores the rest. The calls of the fifth reply are refused. A request that got no reply does not count, and is sent again only when the person taps Try again. The server's daily limit counts every request.
- The reply arrives whole. Streaming is a later protocol version.

## 5. What a module provides

An optional manifest field:

```ts
assistant?: {
  suggestions: readonly string[];
  start: ModuleAction;   // offered while not connected
  Tools: ComponentType<{ children: (module: ModuleTools) => ReactNode }>;
};

type ModuleTools = { ready: boolean; failed: boolean; retry: () => void; tools: ModuleTool[] };
type ModuleTool = ToolSpec & { prepare: (args: unknown) => Prepared };
type Card = { icon: IconSpec; title: string; detail: string };
type Question = { question: string; card: Card; confirm: string; destructive: boolean };
type Done =
  | { ok: true; card: Card; data: unknown; undo: null | (() => { ok: true } | { ok: false; message: string }); warning?: Promise<string | null> }
  | { ok: false; message: string };
type Prepared =
  | { kind: 'read'; data: unknown }
  | ({ kind: 'run'; run: () => Done } & Question)   // the question is for a reply with several writes
  | ({ kind: 'ask'; run: () => Done } & Question)
  | { kind: 'refused'; message: string };
```

`Tools` follows the pattern of `WorkoutToday`: the module loads its own data and hands the result down. Core receives the sources from the route file and imports no module. `prepare` and `run` read the query cache when called, so a second call sees the first. `prepare` checks every argument; nothing from the model is trusted. A `run` behind a question checks again that the thing is still as the card showed it, and refuses otherwise.

| Tool | Risk |
|---|---|
| `get_spending_summary`, `list_entries`, `get_agenda`, `list_tasks`, `get_progress` | read |
| `log_entry`, `add_task` | run, with Undo |
| `complete_task` | run, with Undo; a day before today asks; a day more than 365 days back is refused, as for `get_agenda` and a missed day of `move_task` |
| `edit_entry`, `delete_entry`, `set_budget`, `reopen_task`, `edit_task`, `move_task`, `skip_task`, `delete_task` | ask |

If one reply holds more than one write, every write in it asks, one card at a time.

Setting a reminder asks for notification permission, as the form does. If it is not allowed, the card says that the reminder will not arrive (`warning`, shown once the phone's question is answered).

The tools call the module's `api.ts` through its existing hooks. New records carry source `assistant`.

## 6. Conversation rules

- A call id is executed once. Try again resends the conversation with the results it already has, so nothing is written twice.
- Stop, or closing the screen, aborts the request. Calls not yet run are `declined`. A question that is waiting stays and is prepared again when the screen reopens.
- Typing a new message while a question waits declines it.
- Undo sets that call's result to `undone`, so the model knows.
- Tasks can undo only the latest task change, and only on the day it was made; a card then says why not.
- Undo works offline through the write queue.
- The conversation is kept in memory. It is cleared by New chat, sign-out or restarting the app.

## 7. Required before connecting

Not part of this build, and not optional: a notice of what is sent and to whom, shown before the first message; a switch per module that removes its tools and data; the server's daily limit and token cap.

## 8. Changes to the main design

- The entry is a header button instead of a floating one, which would cover Add entry, New task and Log meal.
- Tools run on the phone, not in the function, because validation, the offline queue and Undo are there. Row-level security still applies.
- Screen context is the module only. The item being viewed comes later.
- It does not open from every screen: the forms and focused screens of section 2 have no button, so that a task in progress is finished or cancelled first.
- Low-risk writes run at once, except when one reply holds several: then each asks, because a bulk change is high risk and Tasks can undo only the latest.

## 9. Decisions

The owner approved all nine.

| # | Question | Decision |
|---|---|---|
| 1 | Header button or floating button? | Header button |
| 2 | Modal sheet or a full pushed screen? | Modal: it closes back to where you were |
| 3 | Run tools on the phone or the server? | Phone |
| 4 | Keep conversations? | No, memory only. Storing needs a table and a privacy choice |
| 5 | Ship the button while not connected? | Yes: it shows the real state and both actions work |
| 6 | A demo mode with scripted answers, to see the states on a phone before the backend? | No. Tests cover them, and they are checked on the phone when connected |
| 7 | May `complete_task` run without asking? | Yes, for today; it has Undo |
| 8 | No button on forms, the workout log, meal capture and suggestions, targets, Settings and the screens under it? | Yes, leave them without |
| 9 | When one reply holds several writes, ask for each? | Yes |
