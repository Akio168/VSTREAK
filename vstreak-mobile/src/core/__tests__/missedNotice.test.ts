import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';
import { setMissedNotice, useMissedNotice } from '@/core/reminders/missedNotice';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// The choice is module state, so this is one story.
test('is not known until it is read, is on by default, and a choice is saved', async () => {
  let release!: (saved: string | null) => void;
  jest.spyOn(AsyncStorage, 'getItem').mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
  const { result } = await renderHook(() => useMissedNotice());
  expect(result.current).toBeUndefined();
  await act(async () => release(null));
  expect(result.current).toBe(true);
  await act(async () => setMissedNotice(false));
  expect(result.current).toBe(false);
  expect(await AsyncStorage.getItem('missedNotice')).toBe('off');
});
