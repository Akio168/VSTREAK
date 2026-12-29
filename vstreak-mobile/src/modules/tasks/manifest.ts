import type { ModuleManifest } from '@/core/modules/registry';
import { TasksBackground } from '@/modules/tasks/Background';
import { icons } from '@/ui/Icon';

export const tasksManifest: ModuleManifest = {
  id: 'tasks',
  title: 'Tasks',
  icon: icons.tasks.ion,
  symbol: icons.tasks.symbol,
  route: 'tasks',
  tabOrder: 40,
  Background: TasksBackground,
};
