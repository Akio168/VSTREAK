import { createRegistry } from '@/core/modules/registry';

// To add a tracker: create src/modules/<name>/manifest.ts, import it here,
// and add a one-line route file at src/app/(tabs)/<route>.tsx.
export const registry = createRegistry([]);
