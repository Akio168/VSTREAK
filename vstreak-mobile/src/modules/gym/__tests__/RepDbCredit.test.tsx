import { Linking } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { RepDbCredit } from '@/modules/gym/components/RepDbCredit';
import { REPDB_CREDIT } from '@/modules/gym/credits';

let mockHasDemos = true;
jest.mock('@/modules/gym/demos/demo', () => ({
  get hasDemos() {
    return mockHasDemos;
  },
}));

test('shows the credit as a link that opens RepDB', async () => {
  mockHasDemos = true;
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await render(<RepDbCredit />);
  expect(screen.getByText(REPDB_CREDIT.text)).toBeTruthy();
  await fireEvent.press(screen.getByRole('link'));
  expect(open).toHaveBeenCalledWith('https://repdb.co');
  open.mockRestore();
});

test('renders nothing in a build without the images', async () => {
  mockHasDemos = false;
  await render(<RepDbCredit />);
  expect(screen.queryByRole('link')).toBeNull();
});
