import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';
import { useLargeText } from '@/ui/useLargeText';

type Props = {
  onCamera: () => void;
  onLibrary: () => void;
  onType: () => void;
  /** A photo is being taken or prepared. */
  busy?: boolean;
  /** Draws the line that sets a pinned dock apart from what scrolls above it. */
  pinned?: boolean;
};

/**
 * The camera, with the two other ways to add a meal beside it. At large text the three go under each other,
 * and belong in the scrolling page: pinned, they would cover half of the screen.
 */
export function CaptureDock({ onCamera, onLibrary, onType, busy = false, pinned = false }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const large = useLargeText();

  const preparing = busy ? (
    <Text variant="footnote" tone="muted" accessibilityLiveRegion="polite" style={styles.center}>
      Preparing your photo…
    </Text>
  ) : null;

  if (large) {
    return (
      <View style={styles.column}>
        <Button title="Take photo" loading={busy} onPress={onCamera} />
        <Button title="Choose from library" variant="ghost" disabled={busy} onPress={onLibrary} />
        <Button title="Enter it myself" variant="ghost" disabled={busy} onPress={onType} />
        {preparing}
      </View>
    );
  }

  const side = (label: string, icon: React.ComponentProps<typeof Ionicons>['name'], onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [styles.side, (pressed || busy) && styles.dim]}
    >
      <Ionicons name={icon} size={28} color={colors.tint} />
      <Text variant="caption" tone="accent" style={styles.center}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <View style={[styles.dock, pinned && styles.pinned]}>
      {preparing}
      <View style={styles.row}>
        {side('Library', 'images-outline', onLibrary)}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Take a photo of your meal"
          accessibilityState={{ disabled: busy, busy }}
          disabled={busy}
          onPress={onCamera}
          style={({ pressed }) => [styles.shutter, pressed && styles.dim]}
        >
          <View style={styles.lens}>
            {busy ? <ActivityIndicator color={colors.onTint} /> : <Ionicons name="camera" size={34} color={colors.onTint} />}
          </View>
        </Pressable>
        {side('Enter it myself', 'create-outline', onType)}
      </View>
    </View>
  );
}

const useStyles = createStyles(({ colors }) => ({
  column: { gap: theme.spacing.sm },
  dock: { gap: theme.spacing.xs, paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.sm },
  pinned: { borderTopWidth: 0.5, borderTopColor: colors.separator, backgroundColor: colors.background },
  row: { flexDirection: 'row', alignItems: 'center' },
  side: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: theme.spacing.xs },
  shutter: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 3,
    borderColor: colors.tintFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lens: { width: 70, height: 70, borderRadius: 35, backgroundColor: colors.tintFill, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  dim: { opacity: 0.6 },
}));
