import type { ModuleManifest } from '@/core/modules/registry';
import { FoodWidget } from '@/modules/food/widgets/FoodWidget';
import { icons } from '@/ui/Icon';

export const foodManifest: ModuleManifest = {
  id: 'food',
  title: 'Food',
  icon: icons.camera.ion,
  symbol: icons.camera.symbol,
  route: 'food',
  tabOrder: 20,
  action: { label: 'Log meal', icon: icons.camera, route: '/food/add' },
  // Between the gym's week and its muscle map.
  widgets: [{ id: 'food-today', order: 15, title: 'Food today', Component: FoodWidget }],
};
