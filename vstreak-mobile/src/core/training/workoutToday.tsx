import { createContext, useContext, type ComponentType, type ReactNode } from 'react';

/** Whether a workout was finished today. Undefined while loading. */
type Child = { children: (finished: boolean | undefined) => ReactNode };

/** A component, not a hook: which module supplies it is only known at run time. */
export type WorkoutTodaySource = ComponentType<Child>;

const Source = createContext<WorkoutTodaySource | undefined>(undefined);

export function WorkoutTodayProvider({ source, children }: { source: WorkoutTodaySource | undefined; children: ReactNode }) {
  return <Source.Provider value={source}>{children}</Source.Provider>;
}

/** Lets a module hear of workouts without knowing where they come from. With no supplier there are none. */
export function WorkoutTodayValue({ children }: Child) {
  const Supplier = useContext(Source);
  return Supplier ? <Supplier>{children}</Supplier> : <>{children(false)}</>;
}

/** Whether anything is offered that depends on a workout. */
export function useHasWorkoutToday(): boolean {
  return useContext(Source) !== undefined;
}
