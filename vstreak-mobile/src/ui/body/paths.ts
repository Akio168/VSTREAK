import type { MuscleGroup } from '@/ui/bodyGroups';

/**
 * One half of a figure in a 100 by 214 view box; the other half is its mirror image.
 * A shape without a group is not a muscle and stays neutral. Shapes copied from docs/design/dashboard-summary.html.
 */
export type BodyShape = { view: 'front' | 'back'; group: MuscleGroup | null; d: string };

export const VIEW_BOX = { width: 100, height: 214 } as const;

const HEAD = 'M39 16 A11 11 0 1 0 61 16 A11 11 0 1 0 39 16 Z';
const NECK = 'M46 27 H54 V34 H46 Z';
const SHOULDER = 'M32 39 C22 39 19 47 20 57 L30 52';
const FOREARM = 'M16 82 L24 85 C22 96 18 108 14 116 L9 114 C10 102 12 91 16 82 Z';

export const BODY_SHAPES: readonly BodyShape[] = [
  { view: 'front', group: null, d: HEAD },
  { view: 'front', group: null, d: NECK },
  { view: 'front', group: 'upper_back', d: 'M45 32 L33 39 L45 39 Z' },
  { view: 'front', group: 'shoulders', d: `${SHOULDER} L35 41 Z` },
  { view: 'front', group: 'chest', d: 'M49 41 L36 41 C31 49 32 58 40 62 C45 63 49 61 49 58 Z' },
  { view: 'front', group: 'biceps', d: 'M20 59 L30 55 C31 66 28 76 24 82 L17 79 C17 71 18 65 20 59 Z' },
  { view: 'front', group: 'forearms', d: FOREARM },
  { view: 'front', group: 'abs', d: 'M49 65 L41 66 C39 78 40 92 44 104 L49 107 Z' },
  { view: 'front', group: 'obliques', d: 'M37 64 L39 66 C37 80 39 94 42 104 L35 108 C36 92 35 78 37 64 Z' },
  { view: 'front', group: 'quads', d: 'M35 110 L48 111 C49 130 46 148 43 160 L35 160 C31 144 31 126 35 110 Z' },
  { view: 'front', group: 'calves', d: 'M35 166 L43 166 C44 180 42 196 40 210 L36 210 C33 195 32 180 35 166 Z' },

  { view: 'back', group: null, d: HEAD },
  { view: 'back', group: null, d: NECK },
  { view: 'back', group: 'upper_back', d: 'M49 30 L45 32 L33 39 L49 58 Z' },
  { view: 'back', group: 'shoulders', d: `${SHOULDER} L36 42 Z` },
  { view: 'back', group: 'lats', d: 'M35 45 L48 61 L48 93 C41 88 36 72 35 45 Z' },
  { view: 'back', group: 'triceps', d: 'M20 59 L31 54 C31 66 28 76 24 82 L17 79 C17 71 18 65 20 59 Z' },
  { view: 'back', group: 'forearms', d: FOREARM },
  { view: 'back', group: 'lower_back', d: 'M41 90 L49 96 L49 104 L40 104 Z' },
  { view: 'back', group: 'glutes', d: 'M49 107 L38 106 C32 112 33 124 39 128 C45 130 49 127 49 123 Z' },
  { view: 'back', group: 'hamstrings', d: 'M35 130 L48 131 C48 142 45 152 43 160 L35 160 C33 150 33 140 35 130 Z' },
  { view: 'back', group: 'calves', d: 'M35 166 L43 166 C47 178 43 190 40 210 L36 210 C33 195 31 178 35 166 Z' },
];
