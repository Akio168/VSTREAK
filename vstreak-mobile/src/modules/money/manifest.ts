import type { ModuleManifest } from '@/core/modules/registry';
import { icons } from '@/ui/Icon';

export const moneyManifest: ModuleManifest = {
  id: 'money',
  title: 'Money',
  icon: icons.money.ion,
  symbol: icons.money.symbol,
  route: 'money',
  tabOrder: 30,
};
