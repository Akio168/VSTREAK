import { View } from 'react-native';
import type { DayMark } from '@/modules/tasks/types';
import { Flame } from '@/ui/Flame';
import { Icon, icons } from '@/ui/Icon';
import { createStyles, useTheme } from '@/ui/theme';

const SIZE = 12;

/** Won is a flame, done a check, open a ring and missed a cross: the shape says it, the colour only helps. */
export function DayMarkIcon({ mark, selected = false, size = SIZE }: { mark: DayMark; selected?: boolean; size?: number }) {
  const styles = useStyles();
  const { colors } = useTheme();
  // On the selected day the marks' own colours are too faint.
  const color = (own: string) => (selected ? colors.onTint : own);
  return (
    <View style={[styles.box, { width: size, height: size }]} testID={mark === 'none' ? undefined : `mark-${mark}`}>
      {mark === 'won' ? <Flame fill="lit" size={size + 2} color={color(colors.streak)} /> : null}
      {mark === 'done' ? <Icon icon={icons.check} size={size} color={color(colors.task)} /> : null}
      {mark === 'missed' ? <Icon icon={icons.cross} size={size} color={color(colors.danger)} /> : null}
      {mark === 'planned' ? <View style={[styles.ring, { borderColor: color(colors.textMuted) }]} /> : null}
    </View>
  );
}

const useStyles = createStyles(() => ({
  box: { alignItems: 'center', justifyContent: 'center' },
  ring: { width: 9, height: 9, borderRadius: 5, borderWidth: 2 },
}));
