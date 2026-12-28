import { MUSCLE_GROUPS, type MuscleGroup } from '@/ui/bodyGroups';

/** Node names in `assets/models/muscles.glb` that belong to each muscle group. All other parts stay neutral. */
export const MODEL_PARTS: Readonly<Record<MuscleGroup, readonly string[]>> = {
  chest: ['pec_major_upper', 'pec_major_lower'],
  shoulders: ['anterior_delt', 'lateral_delt', 'posterior_delt', 'rotator_cuff'],
  upper_back: ['upper_traps', 'mid_traps', 'lower_traps', 'rhomboids'],
  lats: ['upper_lats', 'lower_lats', 'teres_major'],
  lower_back: ['erector_spinae'],
  biceps: ['biceps', 'brachialis'],
  triceps: ['triceps_long', 'triceps_lateral', 'triceps_medial'],
  forearms: ['forearm_flexors', 'forearm_extensors', 'brachioradialis'],
  abs: ['rectus_abdominis', 'transverse_abdominis', 'serratus_anterior'],
  obliques: ['obliques'],
  glutes: ['glute_max', 'glute_med'],
  quads: ['vastus_group', 'rectus_femoris'],
  hamstrings: ['lateral_hamstrings', 'medial_hamstrings'],
  calves: ['gastrocnemius', 'soleus', 'tibialis_anterior', 'fibularis'],
};

const GROUP_OF_PART = new Map(
  MUSCLE_GROUPS.flatMap((group) => MODEL_PARTS[group].map((name) => [name, group] as const)),
);

export const groupOfPart = (nodeName: string): MuscleGroup | null => GROUP_OF_PART.get(nodeName) ?? null;

/** Bones, tendons, skin and the rest of the body: drawn behind the muscles and never selectable. */
export const isBackdropPart = (nodeName: string): boolean =>
  nodeName.startsWith('context') || nodeName === 'body_context';
