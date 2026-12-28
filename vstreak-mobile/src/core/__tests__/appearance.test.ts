import { Appearance } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const apply = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => undefined);

// The choice is module state, so each test loads its own copy.
function fresh(): typeof import('@/core/appearance') {
  let loaded!: typeof import('@/core/appearance');
  jest.isolateModules(() => {
    loaded = require('@/core/appearance');
  });
  return loaded;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  apply.mockClear();
});

test('a choice is applied and saved', async () => {
  fresh().setAppearance('light');
  expect(apply).toHaveBeenLastCalledWith('light');
  expect(await AsyncStorage.getItem('appearance')).toBe('light');
});

test('System hands the appearance back to the phone', () => {
  fresh().setAppearance('system');
  expect(apply).toHaveBeenLastCalledWith('unspecified');
});

test('the saved choice is restored', async () => {
  await AsyncStorage.setItem('appearance', 'dark');
  await fresh().loadAppearance();
  expect(apply).toHaveBeenLastCalledWith('dark');
});

test('a slow restore does not undo a choice made meanwhile', async () => {
  await AsyncStorage.setItem('appearance', 'dark');
  const appearance = fresh();
  const loading = appearance.loadAppearance();
  appearance.setAppearance('light');
  await loading;
  expect(apply).toHaveBeenLastCalledWith('light');
});
