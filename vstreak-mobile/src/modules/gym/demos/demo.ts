// Keep this exact specifier: metro.config.js matches it. This is the only file that may import it.
import { demoAssets, type ExerciseDemo } from '@/modules/gym/demos/demoAssets';

export type { ExerciseDemo };

export function demoFor(slug: string | null, assets: Record<string, ExerciseDemo> = demoAssets): ExerciseDemo | null {
  return slug !== null && Object.hasOwn(assets, slug) ? assets[slug] : null;
}

export const hasDemos = Object.keys(demoAssets).length > 0;
