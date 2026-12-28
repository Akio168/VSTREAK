import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { BurnedTodayProvider, BurnedTodayValue, type BurnedToday, type BurnedTodaySource } from '@/core/energy/burnedToday';

const shown = (burned: BurnedToday | null | undefined) => <Text>{JSON.stringify(burned) ?? 'no supplier'}</Text>;

const supplying = (burned: BurnedToday | null): BurnedTodaySource => ({ children }) => <>{children(burned)}</>;

test.each([{ kcal: 280, missing: 'some' } as const, null])('hands over what the source gives: %p', async (burned) => {
  await render(
    <BurnedTodayProvider source={supplying(burned)}>
      <BurnedTodayValue>{shown}</BurnedTodayValue>
    </BurnedTodayProvider>,
  );
  expect(screen.getByText(JSON.stringify(burned))).toBeTruthy();
});

test('gives undefined when no module supplies the number', async () => {
  await render(
    <BurnedTodayProvider source={undefined}>
      <BurnedTodayValue>{shown}</BurnedTodayValue>
    </BurnedTodayProvider>,
  );
  expect(screen.getByText('no supplier')).toBeTruthy();
});

test('gives undefined outside a provider', async () => {
  await render(<BurnedTodayValue>{shown}</BurnedTodayValue>);
  expect(screen.getByText('no supplier')).toBeTruthy();
});
