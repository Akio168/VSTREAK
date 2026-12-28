import { createContext, useContext, type ComponentType, type ReactNode } from 'react';

// A price on a meal is an expense. The food screens reach it through here, without knowing who keeps it.

export type MealPrice = { amountMinor: number; currency: string };
export type PricedMeal = { id: string; title: string; localDate: string };

export type MealExpenseValue = {
  /** Null when there is none, undefined while that is not known. */
  price: MealPrice | null | undefined;
  /** The price could not be loaded. */
  failed: boolean;
  /** Of the price, or the setting for a new one. */
  currency: string;
  /** Null removes the price. */
  save: (meal: PricedMeal, amountMinor: number | null) => { ok: true } | { ok: false; message: string };
};

type Props = {
  /** Null for a meal that is not saved yet. */
  mealId: string | null;
  /** Given undefined when no module supplies prices. */
  children: (expense: MealExpenseValue | undefined) => ReactNode;
};

/** A component, not a hook: which module supplies it is only known at run time. */
export type MealExpenseSource = ComponentType<Props>;

const Source = createContext<MealExpenseSource | undefined>(undefined);

export function MealExpenseProvider({ source, children }: { source: MealExpenseSource | undefined; children: ReactNode }) {
  return <Source.Provider value={source}>{children}</Source.Provider>;
}

export function MealExpenseValueOf({ mealId, children }: Props) {
  const Supplier = useContext(Source);
  return Supplier ? <Supplier mealId={mealId}>{children}</Supplier> : <>{children(undefined)}</>;
}
