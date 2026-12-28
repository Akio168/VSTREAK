import { createRegistry } from '@/core/modules/registry';
import { foodManifest } from '@/modules/food/manifest';
import { gymManifest } from '@/modules/gym/manifest';
import { moneyManifest } from '@/modules/money/manifest';
import { tasksManifest } from '@/modules/tasks/manifest';

// To add a tracker: create src/modules/<name>/manifest.ts, import it here,
// and add its route files under src/app/(tabs)/<route>/ (one-line re-exports of its screens).
export const registry = createRegistry([gymManifest, foodManifest, moneyManifest, tasksManifest]);
