import { View } from 'react-native';
import type { DayMark } from '@/modules/tasks/types';
import { Icon, icons } from '@/ui/Icon';
import { createStyles, useTheme } from '@/ui/theme';

const SIZE = 12;

/** Done is a check, open a ring and missed a cross: the shape says it, the colour only helps. */
export function DayMarkIcon({ mark, selected = false }: { mark: DayMark; selected?: boolean }) {
  const styles = useStyles();
  const { colors } = useTheme();
  // On the selected day the marks' own colours are too faint.
  const color = (own: string) => (selected ? colors.onTint : own);
  return (
    <View style={styles.box} testID={mark === 'none' ? undefined : `mark-${mark}`}>
      {mark === 'done' ? <Icon icon={icons.check} size={SIZE} color={color(colors.task)} /> : null}
      {mark === 'missed' ? <Icon icon={icons.cross} size={SIZE} color={color(colors.danger)} /> : null}
      {mark === 'planned' ? <View style={[styles.ring, { borderColor: color(colors.textMuted) }]} /> : null}
    </View>
  );
}

const useStyles = createStyles(() => ({
  box: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 9, height: 9, borderRadius: 5, borderWidth: 2 },
}));
