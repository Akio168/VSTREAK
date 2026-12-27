import type { ModuleManifest } from '@/core/modules/registry';
import { REPDB_CREDIT } from '@/modules/gym/credits';

export const gymManifest: ModuleManifest = {
  id: 'gym',
  title: 'Gym',
  icon: 'barbell-outline',
  route: 'gym',
  tabOrder: 10,
  credits: [REPDB_CREDIT],
};
