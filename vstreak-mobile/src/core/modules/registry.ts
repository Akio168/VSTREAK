import type { ComponentType } from 'react';
import type { ModuleAssistant } from '@/core/assistant/types';
import type { BurnedTodaySource } from '@/core/energy/burnedToday';
import type { MealExpenseSource } from '@/core/money/mealExpense';
import type { WorkoutTodaySource } from '@/core/training/workoutToday';
import type { IconSpec } from '@/ui/Icon';

/** Third-party material that must be credited. Settings lists them. */
export type ModuleCredit = { text: string; url: string };

/** One card on the dashboard. `title` is what is shown if the card fails; orders leave gaps for other modules. */
export type ModuleWidget = { id: string; order: number; title: string; Component: ComponentType };

/** The one thing a module offers to do from the dashboard. */
export type ModuleAction = { label: string; icon: IconSpec; route: string };

export type ModuleManifest = {
  /** Unique, stable id, for example "gym". */
  id: string;
  title: string;
  /** The tab's icon: an Ionicons glyph name, and the SF Symbol that replaces it on iOS. */
  icon: string;
  symbol?: IconSpec['symbol'];
  /** Route file name under src/app/(tabs)/, for example "gym". */
  route: string;
  tabOrder: number;
  widgets?: readonly ModuleWidget[];
  action?: ModuleAction;
  credits?: readonly ModuleCredit[];
  /** Supplies the calories burned today to other modules' widgets. At most one module may. */
  BurnedToday?: BurnedTodaySource;
  /** Keeps the price of another module's meals. At most one module may. */
  MealExpense?: MealExpenseSource;
  /** Says whether a workout was finished today. At most one module may. */
  WorkoutToday?: WorkoutTodaySource;
  /** Mounted once, around whichever tab is open. It shows nothing. */
  Background?: ComponentType;
  /** What the assistant can do in this module. */
  assistant?: ModuleAssistant;
};

export function createRegistry(manifests: readonly ModuleManifest[]) {
  const ids = new Set<string>();
  const routes = new Set<string>();
  const widgetIds = new Set<string>();
  let burnedToday: BurnedTodaySource | undefined;
  let mealExpense: MealExpenseSource | undefined;
  let workoutToday: WorkoutTodaySource | undefined;
  for (const m of manifests) {
    if (ids.has(m.id)) throw new Error(`Duplicate module id: ${m.id}`);
    if (routes.has(m.route)) throw new Error(`Duplicate module route: ${m.route}`);
    ids.add(m.id);
    routes.add(m.route);
    if (m.BurnedToday) {
      if (burnedToday) throw new Error('Two modules supply BurnedToday');
      burnedToday = m.BurnedToday;
    }
    if (m.MealExpense) {
      if (mealExpense) throw new Error('Two modules supply MealExpense');
      mealExpense = m.MealExpense;
    }
    if (m.WorkoutToday) {
      if (workoutToday) throw new Error('Two modules supply WorkoutToday');
      workoutToday = m.WorkoutToday;
    }
    for (const w of m.widgets ?? []) {
      if (widgetIds.has(w.id)) throw new Error(`Duplicate widget id: ${w.id}`);
      widgetIds.add(w.id);
    }
  }

  const tabs = (): ModuleManifest[] => [...manifests].sort((a, b) => a.tabOrder - b.tabOrder);

  return {
    all: (): ModuleManifest[] => [...manifests],
    tabs,
    /** The dashboard has room for one: the first in tab order. */
    action: (): ModuleAction | undefined => tabs().find((m) => m.action)?.action,
    burnedToday: (): BurnedTodaySource | undefined => burnedToday,
    mealExpense: (): MealExpenseSource | undefined => mealExpense,
    workoutToday: (): WorkoutTodaySource | undefined => workoutToday,
    backgrounds: (): { id: string; Component: ComponentType }[] =>
      manifests.flatMap((m) => (m.Background ? [{ id: m.id, Component: m.Background }] : [])),
    assistants: (): { id: string; assistant: ModuleAssistant }[] =>
      tabs().flatMap((m) => (m.assistant ? [{ id: m.id, assistant: m.assistant }] : [])),
    credits: (): ModuleCredit[] => tabs().flatMap((m) => m.credits ?? []),
    widgets: (): ModuleWidget[] =>
      manifests.flatMap((m) => m.widgets ?? []).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id)),
  };
}

export type ModuleRegistry = ReturnType<typeof createRegistry>;
