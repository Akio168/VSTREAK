import { useQueryClient } from '@tanstack/react-query';
import type { ModuleAssistant } from '@/core/assistant/types';
import { useAuth } from '@/core/auth/AuthProvider';
import { resolveTimeZone } from '@/core/dates';
import { newId } from '@/core/offline/ids';
import { useProfile } from '@/core/profile/profile';
import { reminders } from '@/core/reminders/reminders';
import { useReminderPermission } from '@/core/reminders/useReminderPermission';
import { xpKeys } from '@/core/xp/events';
import { useXpTotalQuery } from '@/core/xp/useXpTotal';
import type { TaskState } from '@/modules/tasks/api';
import { useTaskActions } from '@/modules/tasks/hooks/useTaskActions';
import { useTasksLoad } from '@/modules/tasks/hooks/useTasksLoad';
import { useTaskState } from '@/modules/tasks/hooks/useTaskState';
import { taskKeys } from '@/modules/tasks/keys';
import { taskTools } from '@/modules/tasks/tools';
import { icons } from '@/ui/Icon';

const TaskTools: ModuleAssistant['Tools'] = ({ children }) => {
  const queryClient = useQueryClient();
  const userId = useAuth().session?.user.id;
  const { data: profile } = useProfile();
  const state = useTaskState();
  const xp = useXpTotalQuery();
  const { failed, retry } = useTasksLoad();
  const actions = useTaskActions();
  const { permission } = useReminderPermission();

  const tools = taskTools({
    // From the cache, not from this render, so that a second call sees the first.
    state: () => queryClient.getQueryData<TaskState>(taskKeys.state(userId)),
    xp: () => queryClient.getQueryData<number>(xpKeys.total(userId)),
    context: () => ({
      userId: userId ?? '',
      now: new Date(),
      timeZone: resolveTimeZone(profile?.timezone),
      source: 'assistant',
      newId,
    }),
    actions,
    remindersOff: permission === 'denied',
    askReminders: reminders.ask,
  });

  return <>{children({ ready: !!profile && !!state.data && xp.data !== undefined, failed, retry, tools })}</>;
};

export const tasksAssistant: ModuleAssistant = {
  suggestions: ['What is due today?', 'Remind me to email my tutor at 5 pm'],
  start: { label: 'New task', icon: icons.tasks, route: '/tasks/add' },
  Tools: TaskTools,
};
