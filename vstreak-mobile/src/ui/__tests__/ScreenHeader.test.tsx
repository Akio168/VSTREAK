import { fireEvent, render, screen } from '@testing-library/react-native';
import * as largeText from '@/ui/useLargeText';
import { ScreenHeader } from '@/ui/ScreenHeader';

const large = jest.spyOn(largeText, 'useLargeText');

const show = () => render(<ScreenHeader eyebrow="Today" title="Food" onProfile={jest.fn()} onAssistant={jest.fn()} />);
const direction = () => {
  const style = screen.getByTestId('screen-header').props.style;
  return [style].flat()[0].flexDirection;
};

test('has the assistant before Settings', async () => {
  large.mockReturnValue(false);
  await show();
  expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual(['Assistant', 'Settings']);
  expect(direction()).toBe('row');
});

test('with large text the buttons take their own row above the title', async () => {
  large.mockReturnValue(true);
  await show();
  expect(direction()).toBe('column-reverse');
  await fireEvent.press(screen.getByRole('button', { name: 'Assistant' }));
});
