import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';
import type { PreparedPhoto } from '@/core/photos/preparePhoto';
import { createStyles, theme } from '@/ui/theme';

/** Leaves the meal without saving. Lies over the photo where there is one. */
export function CloseButton({ onPress }: { onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Close"
      onPress={onPress}
      style={({ pressed }) => [styles.close, pressed && styles.pressed]}
    >
      <Ionicons name="close" size={24} color="#FFFFFF" />
    </Pressable>
  );
}

/** The photo of the meal across the whole width of the screen. */
export function PhotoHero({ photo, height, onClose }: { photo: PreparedPhoto; height: number; onClose: () => void }) {
  const styles = useStyles();
  return (
    <View style={[styles.hero, { height }]}>
      <Image source={{ uri: photo.uri }} contentFit="cover" accessible accessibilityLabel="Photo of the meal" style={styles.image} />
      <View style={styles.corner}>
        <CloseButton onPress={onClose} />
      </View>
    </View>
  );
}

const useStyles = createStyles(({ colors }) => ({
  // Out through the padding of the screen, to its edges.
  hero: { marginHorizontal: -theme.spacing.gutter, marginTop: -theme.spacing.md, backgroundColor: colors.fill },
  image: { width: '100%', height: '100%' },
  corner: { position: 'absolute', top: theme.spacing.sm, left: theme.spacing.gutter },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    // Dark in both appearances, because it lies over a photo.
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
}));
