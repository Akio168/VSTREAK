import type { ModuleManifest } from '@/core/modules/registry';
import { GymBurnedToday } from '@/modules/gym/BurnedToday';
import { MUSCLE_MODEL_CREDIT, MUSCLE_MODEL_SOURCE_CREDIT, REPDB_CREDIT } from '@/modules/gym/credits';
import { MusclesWidget } from '@/modules/gym/widgets/MusclesWidget';
import { RecordsWidget } from '@/modules/gym/widgets/RecordsWidget';
import { TrainingWidget } from '@/modules/gym/widgets/TrainingWidget';
import { WeekWidget } from '@/modules/gym/widgets/WeekWidget';
import { GymWorkoutToday } from '@/modules/gym/WorkoutToday';
import { icons } from '@/ui/Icon';

export const gymManifest: ModuleManifest = {
  id: 'gym',
  title: 'Gym',
  icon: icons.gym.ion,
  symbol: icons.gym.symbol,
  route: 'gym',
  tabOrder: 10,
  BurnedToday: GymBurnedToday,
  WorkoutToday: GymWorkoutToday,
  widgets: [
    { id: 'gym-week', order: 10, title: 'This week', Component: WeekWidget },
    { id: 'gym-muscles', order: 17, title: 'Muscles', Component: MusclesWidget },
    { id: 'gym-training', order: 20, title: 'Training', Component: TrainingWidget },
    { id: 'gym-records', order: 50, title: 'Records', Component: RecordsWidget },
  ],
  credits: [REPDB_CREDIT, MUSCLE_MODEL_CREDIT, MUSCLE_MODEL_SOURCE_CREDIT],
};
