import { useWindowDimensions } from 'react-native';

// From this text size things that sit side by side go under each other.
const STACK_FONT_SCALE = 1.3;

export function useLargeText(): boolean {
  return useWindowDimensions().fontScale > STACK_FONT_SCALE;
}
