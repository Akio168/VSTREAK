import { act, renderHook } from '@testing-library/react-native';
import { useNow } from '@/modules/gym/hooks/useNow';

// useFocusEffect runs its callback while the screen is focused; in tests the screen is always focused.
jest.mock('expo-router', () => {
  const React = require('react');
  return { useFocusEffect: (callback: () => void | (() => void)) => React.useEffect(callback, [callback]) };
});

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-21T12:00:00.000Z'));
});
let setSpy: jest.SpyInstance | undefined;
let clearSpy: jest.SpyInstance | undefined;
afterEach(() => {
  // Restore before leaving fake timers, or the spies would put the fake functions back.
  setSpy?.mockRestore();
  clearSpy?.mockRestore();
  jest.useRealTimers();
});

test('returns the current time and ticks every interval', async () => {
  const { result } = await renderHook(() => useNow(1000));
  expect(result.current.toISOString()).toBe('2026-12-21T12:00:00.000Z');
  await act(async () => {
    jest.advanceTimersByTime(3000);
  });
  expect(result.current.toISOString()).toBe('2026-12-21T12:00:03.000Z');
});

test('stops ticking after unmount', async () => {
  // React keeps its own timers under fake timers, so assert on the interval itself rather than the total count.
  setSpy = jest.spyOn(global, 'setInterval');
  clearSpy = jest.spyOn(global, 'clearInterval');
  const { unmount } = await renderHook(() => useNow(1000));
  expect(setSpy).toHaveBeenCalledTimes(1);
  const id = setSpy.mock.results[0].value;
  expect(clearSpy).not.toHaveBeenCalledWith(id);
  await unmount();
  expect(clearSpy).toHaveBeenCalledWith(id);
});
