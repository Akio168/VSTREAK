import { Pressable, View } from 'react-native';
import { Icon, icons, type IconSpec } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { createStyles, fonts, theme, useTheme } from '@/ui/theme';
import { useLargeText } from '@/ui/useLargeText';

type Props = {
  /** A short line over the title, usually the date. */
  eyebrow?: string;
  title: string;
  onProfile: () => void;
  onAssistant: () => void;
};

// The large title stops growing here, so that it stays on one line.
const MAX_TITLE_SCALE = 2.4;

/** The top of a tab's first screen: the large title, and the ways to the assistant and to Settings. */
export function ScreenHeader({ eyebrow, title, onProfile, onAssistant }: Props) {
  const styles = useStyles();
  // With large text the buttons take their own row above, so that the title stays on one line.
  const large = useLargeText();
  return (
    <View testID="screen-header" style={large ? styles.stacked : styles.row}>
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
      <View style={styles.buttons}>
        <Round label="Assistant" icon={icons.assistant} onPress={onAssistant} />
        <Round label="Settings" icon={icons.profile} onPress={onProfile} />
      </View>
    </View>
  );
}

function Round({ label, icon, onPress }: { label: string; icon: IconSpec; onPress: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.round, pressed && styles.pressed]}
    >
      <Icon icon={icon} color={colors.text} />
    </Pressable>
  );
}

const useStyles = createStyles(({ colors }) => ({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: theme.spacing.sm },
  stacked: { flexDirection: 'column-reverse', gap: theme.spacing.sm },
  titles: { flexShrink: 1 },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', gap: theme.spacing.sm },
  eyebrow: { fontFamily: fonts.semibold },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
}));
