import { useWindowDimensions } from 'react-native';
import { theme } from '@/ui/theme';

/** Seven 44 pt targets do not fit between the gutters of a narrow screen, so their row reaches into them. */
export function useWeekInset(): number {
  const { width } = useWindowDimensions();
  return Math.min(0, (width - 2 * theme.spacing.gutter - 7 * 44) / 2);
}
