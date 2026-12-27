export type ExerciseDemo = { start: number; peak: number };

/**
 * Empty on purpose. The images may not be committed, so metro.config.js swaps this module for
 * assets/exercise-demos/index.js when that git-ignored file exists. Tests and type checks always see this one.
 */
export const demoAssets: Record<string, ExerciseDemo> = {};
