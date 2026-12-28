import { renderHook } from '@testing-library/react-native';
import { useCurrency } from '@/core/money/useCurrency';

let mockProfile: { currency?: string } | undefined;
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: mockProfile }) }));

test.each([
  [undefined, 'SGD'],
  // A profile cached before the column existed.
  [{}, 'SGD'],
  [{ currency: 'MYR' }, 'MYR'],
])('with the profile %j the currency is %s', async (profile, currency) => {
  mockProfile = profile;
  const { result } = await renderHook(() => useCurrency());
  expect(result.current).toBe(currency);
});
