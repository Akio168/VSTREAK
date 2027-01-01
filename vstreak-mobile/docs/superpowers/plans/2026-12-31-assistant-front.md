# Assistant Front End Implementation Plan

> **For implementers:** Work in order, one task at a time; all share one checkout. Every task that changes files ends with a commit of its own files only.

**Goal:** The assistant's screens and on-phone tools, showing "Not connected yet" until a backend exists.

**Spec:** `docs/superpowers/specs/2026-12-31-assistant-design.md`. It holds the rules and types; this plan does not repeat them. **Branch:** `app-redesign`.

## Constraints

- Commands run in `vstreak-mobile/`. Tests: `npm test -- --maxWorkers=2`, and `npm run typecheck`. Both pass at the end of every code task. No Docker or emulator without asking.
- No new package. No migration, Edge Function or hosted change.
- Modules never import each other; `src/core` and `src/ui` never import a module.
- No scripted or sample answers outside test files.
- Commit with explicit paths, never `git add -A`. No co-author or tool lines. No push or merge.

## Gate

| Gate | When | What |
|---|---|---|
| A | before Task 1 | the mockup and the decisions of spec section 9 |

## Tasks

Size says how demanding a task is: S mechanical, M normal feature work, L hard design or debugging.

| # | Task | Owner | Size | Needs |
|---|---|---|---|---|
| 1 | Types, client seam, manifest field | Full-stack | S | gate A |
| 2 | Turn runner | Full-stack | L | 1 |
| 3 | Money tools and Undo | Full-stack | M | 1 |
| 4 | Tasks tools | Full-stack | M | 1 |
| 5 | Session and tool sources | Full-stack | M | 2 |
| 6 | Conversation components | UI/UX | M | 1 |
| 7 | Assistant screen and route | UI/UX | M | 5, 6 |
| 8 | Entry buttons | UI/UX | S | 7 |
| 9 | Review and phone check | Manager, then UI/UX | M | 3, 4, 8 |

Tasks 2, 3, 4 and 6 are independent of each other.

### Task 1: Types, client seam, manifest field

**Files:** create `src/core/assistant/types.ts`, `client.ts`; modify `src/core/modules/registry.ts` and its test.

**Produces:** the types of spec sections 4 and 5; `assistantClient: AssistantClient | null` set to `null`; `ModuleManifest.assistant`; `registry.assistants(): { id: string; assistant: NonNullable<ModuleManifest['assistant']> }[]` in tab order.

- [ ] Test first: `assistants()` skips modules without the field and keeps tab order.

### Task 2: Turn runner

**Files:** create `src/core/assistant/turn.ts`; test.

**Consumes:** the types of Task 1. **Produces:** a state object (messages, pending question, undo functions by call id, status `idle | working | asking | error`) and functions without React: `send`, `confirm`, `cancel`, `stop`, `retry`, `undo`, `reset`, each taking the client and a `getTools()`.

- [ ] Tests with a fake client, written first: read then answer; run; ask then confirm and cancel; a new message while asking; two writes in one reply both ask; unknown tool and bad arguments become `refused`; a repeated call id runs once; retry after a failure writes nothing again; stop; the 5-request cap; the 40-message cut; undo marks `undone` and a refused undo keeps the message.
- [ ] Every call has exactly one result in every request the fake receives.

### Task 3: Money tools and Undo

**Files:** create `src/modules/money/assistant.tsx` and `tools.ts`; modify `hooks/useMoneyActions.ts`, `manifest.ts`; tests.

**Produces:** `manifest.assistant` with `log_entry`, `edit_entry`, `delete_entry`, `set_budget`, `get_spending_summary`, `list_entries`; `useMoneyActions().undo(result)`, which changes the loaded list and queues `result.undo`, and refuses another user's writes.

- [ ] Amounts are parsed by the same function as the entry form; dates and categories by `api.ts`.
- [ ] `ready` only when profile, entries and budgets are loaded.
- [ ] Test the risk kind of every tool, bad arguments, source `assistant`, undo of each write, and a confirm after the entry changed.

### Task 4: Tasks tools

**Files:** create `src/modules/tasks/assistant.tsx` and `tools.ts`; modify `hooks/useTaskActions.ts`, `manifest.ts`; tests.

**Produces:** `manifest.assistant` with `add_task`, `complete_task`, `reopen_task`, `edit_task`, `move_task`, `skip_task`, `delete_task`, `get_agenda`, `list_tasks`, `get_progress`. `editTask` and `moveTask` of the hook take an optional `source`, as `createTask` does.

- [ ] `ready` only when profile, task state and XP total are loaded.
- [ ] `complete_task` for a day before today asks.
- [ ] Test the risk kind of every tool, bad arguments, source `assistant` (a moved copy of a series included), the refused older undo, and a confirm after the task changed.

### Task 5: Session and tool sources

**Files:** create `src/core/assistant/AssistantProvider.tsx`, `ToolSources.tsx`, `useAssistant.ts`; modify `src/app/_layout.tsx`; tests.

**Consumes:** Task 2, `registry.assistants()` as a prop. **Produces:** the provider holding the state above the screen; `ToolSources`, which nests the modules' `Tools` and gives `{ ready, failed, retry, tools }`; `useAssistant()` with the state, the actions of Task 2 and `online`.

- [ ] `ToolSources` throws on two tools with the same name, in a test.
- [ ] The state is cleared on sign-out, in a test.
- [ ] Leaving the screen aborts the request and keeps a waiting question.
- [ ] With `assistantClient` null no `Tools` component is mounted, in a test.

### Task 6: Conversation components

**Files:** create `src/core/assistant/components/` (`MessageBubble`, `ResultCard`, `AskCard`, `Composer`, `Suggestions`, `Notice`); add `assistant`, `send`, `stop` to `src/ui/Icon.tsx`; tests.

- [ ] As in the mockup, from `theme` only and with `src/ui` components.
- [ ] 44 pt targets and screen-reader labels; Send says when it is disabled; large text stacks the card's action under its title.

### Task 7: Assistant screen and route

**Files:** create `src/core/assistant/AssistantScreen.tsx`, `src/app/assistant.tsx`; modify `src/app/_layout.tsx`; tests.

- [ ] Every state of spec section 3, not connected first, each in a test.
- [ ] Modal presentation; the composer stays above the keyboard on both platforms.
- [ ] "Add an entry" and "New task" close the assistant, then open the form over its tab.
- [ ] New answers and errors are announced.

### Task 8: Entry buttons

**Files:** modify `src/ui/ScreenHeader.tsx`, the five screens that use it, and the layouts of Gym, Food and Money; tests.

- [ ] Exactly the screens of spec section 2, with `?from=`. A form has no button.
- [ ] `ScreenHeader` keeps a gap of `spacing.sm` between the titles and the two buttons. With large text (`useLargeText`) the buttons take their own row above the title, as in the mockup, so the title stays on one line.

### Task 9: Review and phone check

- [ ] Code review, the full test run and typecheck.
- [ ] On a phone, with the owner's yes: the button on each listed screen, the sheet, not connected, light and dark, largest text, VoiceOver or TalkBack. The conversation states cannot be seen on a phone until a backend is connected; say so.
