import { fireEvent, render, screen } from '@testing-library/react-native';
import { Button } from '@/ui/Button';

test('calls onPress when pressed', async () => {
  const onPress = jest.fn();
  await render(<Button title="Save" onPress={onPress} />);
  await fireEvent.press(screen.getByText('Save'));
  expect(onPress).toHaveBeenCalledTimes(1);
});

test('does not call onPress when disabled', async () => {
  const onPress = jest.fn();
  await render(<Button title="Save" onPress={onPress} disabled />);
  await fireEvent.press(screen.getByText('Save'));
  expect(onPress).not.toHaveBeenCalled();
});

test('does not call onPress while loading', async () => {
  const onPress = jest.fn();
  await render(<Button title="Save" onPress={onPress} loading />);
  await fireEvent.press(screen.getByRole('button'));
  expect(onPress).not.toHaveBeenCalled();
});
