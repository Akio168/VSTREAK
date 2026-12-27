import { createContext, useContext, type ComponentType, type ReactNode } from 'react';

/** `missing` says how many of today's workouts lack a bodyweight for an estimate. */
export type BurnedToday = { kcal: number; missing: 'none' | 'some' | 'all' };

/** Null while loading, undefined when no module supplies the number. */
type Child = { children: (burned: BurnedToday | null | undefined) => ReactNode };

/** A component, not a hook: which module supplies it is only known at run time. */
export type BurnedTodaySource = ComponentType<Child>;

const Source = createContext<BurnedTodaySource | undefined>(undefined);

export function BurnedTodayProvider({ source, children }: { source: BurnedTodaySource | undefined; children: ReactNode }) {
  return <Source.Provider value={source}>{children}</Source.Provider>;
}

/** Lets a widget show the number without knowing the module it comes from. */
export function BurnedTodayValue({ children }: Child) {
  const Supplier = useContext(Source);
  return Supplier ? <Supplier>{children}</Supplier> : <>{children(undefined)}</>;
}
