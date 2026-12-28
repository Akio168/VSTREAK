import type { ModuleManifest } from '@/core/modules/registry';
import { FoodWidget } from '@/modules/food/widgets/FoodWidget';

export const foodManifest: ModuleManifest = {
  id: 'food',
  title: 'Food',
  icon: 'restaurant-outline',
  route: 'food',
  tabOrder: 20,
  // Between the gym's week and its numbers.
  widgets: [{ id: 'food-today', order: 15, title: 'Food today', Component: FoodWidget }],
};
