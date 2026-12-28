import type { ModuleManifest } from '@/core/modules/registry';
import { GymBurnedToday } from '@/modules/gym/BurnedToday';
import { MUSCLE_MODEL_CREDIT, MUSCLE_MODEL_SOURCE_CREDIT, REPDB_CREDIT } from '@/modules/gym/credits';
import { MusclesWidget } from '@/modules/gym/widgets/MusclesWidget';
import { NumbersWidget } from '@/modules/gym/widgets/NumbersWidget';
import { RecordsWidget } from '@/modules/gym/widgets/RecordsWidget';
import { WeekWidget } from '@/modules/gym/widgets/WeekWidget';
import { WorkoutWidget } from '@/modules/gym/widgets/WorkoutWidget';
import { icons } from '@/ui/Icon';

export const gymManifest: ModuleManifest = {
  id: 'gym',
  title: 'Gym',
  icon: icons.gym.ion,
  symbol: icons.gym.symbol,
  route: 'gym',
  tabOrder: 10,
  BurnedToday: GymBurnedToday,
  widgets: [
    { id: 'gym-week', order: 10, title: 'This week', Component: WeekWidget },
    { id: 'gym-numbers', order: 20, title: 'Calories and sets', Component: NumbersWidget },
    { id: 'gym-workout', order: 30, title: 'Workout', Component: WorkoutWidget },
    { id: 'gym-muscles', order: 40, title: 'Muscles', Component: MusclesWidget },
    { id: 'gym-records', order: 50, title: 'Records', Component: RecordsWidget },
  ],
  credits: [REPDB_CREDIT, MUSCLE_MODEL_CREDIT, MUSCLE_MODEL_SOURCE_CREDIT],
};
