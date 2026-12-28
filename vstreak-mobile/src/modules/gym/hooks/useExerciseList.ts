import { useMemo, useState } from 'react';
import { equipmentFilters, filterExercises, type EquipmentFilter } from '@/modules/gym/exercises';
import { useExercises } from '@/modules/gym/hooks/useExercises';
import { useRegionMap } from '@/modules/gym/hooks/useRegionMap';

/** The state behind both exercise lists: search, equipment filter and the muscle regions for the rows. */
export function useExerciseList() {
  const { data: exercises } = useExercises();
  const { data: regions } = useRegionMap();
  const [query, setQuery] = useState('');
  const [chosen, setFilter] = useState<EquipmentFilter>('all');

  const active = useMemo(() => (exercises ?? []).filter((e) => !e.archived), [exercises]);
  const filters = useMemo(() => equipmentFilters(active), [active]);
  // Derived, not stored: when the chosen chip disappears the list falls back in the same render.
  const filter = filters.some((f) => f.value === chosen) ? chosen : 'all';
  const visible = useMemo(() => filterExercises(active, query, filter), [active, query, filter]);

  return { loading: exercises === undefined, query, setQuery, filter, setFilter, filters, visible, regions };
}
