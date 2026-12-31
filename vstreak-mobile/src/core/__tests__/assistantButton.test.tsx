import { fireEvent, render, screen, within } from '@testing-library/react-native';
import type { ComponentType, ReactNode } from 'react';
import FoodLayout from '@/app/(tabs)/food/_layout';
import GymLayout from '@/app/(tabs)/gym/_layout';
import MoneyLayout from '@/app/(tabs)/money/_layout';
import TasksLayout from '@/app/(tabs)/tasks/_layout';

const mockPush = jest.fn();
jest.mock('expo-router', () => {
  const { View } = require('react-native');
  const Stack = ({ children }: { children: ReactNode }) => children;
  Stack.Screen = ({ name, options }: { name: string; options: { headerRight?: () => ReactNode } }) =>
    options.headerRight ? <View testID={name}>{options.headerRight()}</View> : null;
  return { Stack, useRouter: () => ({ push: mockPush }) };
});

// Exactly the screens of the design: a form, a focused screen and a first screen (which has its own) have none.
const layouts: [string, ComponentType, string[]][] = [
  ['money', MoneyLayout, ['all']],
  ['gym', GymLayout, ['library', 'history', 'progress', 'exercise/[id]', 'workout/[id]']],
  ['food', FoodLayout, ['meal/[id]']],
  ['tasks', TasksLayout, []],
];

test.each(layouts)('%s has the button in the header of the right screens', async (from, Layout, names) => {
  await render(<Layout />);
  expect(screen.queryAllByRole('button', { name: 'Assistant' })).toHaveLength(names.length);
  for (const name of names) {
    mockPush.mockClear();
    await fireEvent.press(within(screen.getByTestId(name)).getByRole('button', { name: 'Assistant' }));
    expect(mockPush).toHaveBeenCalledWith(`/assistant?from=${from}`);
  }
});
