import { Pressable, View } from 'react-native';
import { Icon, icons } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { createStyles, useTheme } from '@/ui/theme';

type Props = {
  /** A short line over the title, usually the date. */
  eyebrow?: string;
  title: string;
  onProfile: () => void;
};

// The large title stops growing here, so that it stays on one line.
const MAX_TITLE_SCALE = 2.4;

/** The top of a tab's first screen: the large title, and the way to Settings. */
export function ScreenHeader({ eyebrow, title, onProfile }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <View style={styles.titles}>
        {eyebrow ? (
          <Text variant="footnote" tone="muted" style={styles.eyebrow}>
            {eyebrow}
          </Text>
        ) : null}
        <Text variant="largeTitle" accessibilityRole="header" maxFontSizeMultiplier={MAX_TITLE_SCALE}>
          {title}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Settings"
        onPress={onProfile}
        style={({ pressed }) => [styles.profile, pressed && styles.pressed]}
      >
        <Icon icon={icons.profile} color={colors.text} />
      </Pressable>
    </View>
  );
}

const useStyles = createStyles(({ colors }) => ({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  titles: { flexShrink: 1 },
  eyebrow: { fontWeight: '600' },
  profile: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
}));
