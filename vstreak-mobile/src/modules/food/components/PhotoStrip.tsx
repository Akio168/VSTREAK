import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import type { PreparedPhoto } from '@/core/photos/preparePhoto';
import { usePhotoSource } from '@/modules/food/hooks/usePhotoSource';
import type { FoodPhoto } from '@/modules/food/types';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';

/** The photos of the form, each with its own button to take it out again. */
export function PhotoStrip({ photos, onRemove }: { photos: readonly PreparedPhoto[]; onRemove?: (photo: PreparedPhoto) => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.strip}>
      {photos.map((photo, index) => (
        // The button lies inside this box: Android ignores touches outside a parent.
        <View key={photo.id} style={styles.holder}>
          <Image
            source={{ uri: photo.uri }}
            contentFit="cover"
            accessible
            accessibilityLabel={`Meal photo ${index + 1}`}
            style={styles.thumb}
          />
          {onRemove ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove photo ${index + 1}`}
              onPress={() => onRemove(photo)}
              style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
            >
              <View style={styles.badge}>
                <Ionicons name="close" size={16} color={colors.text} />
              </View>
            </Pressable>
          ) : null}
        </View>
      ))}
    </View>
  );
}

/** One photo of a saved meal, from this phone or from storage. */
export function SavedPhoto({ photo, label, size, fill }: { photo: FoodPhoto; label: string; size?: number; fill?: boolean }) {
  const styles = useStyles();
  const source = usePhotoSource(photo);
  // Which address failed, so a new one is tried again.
  const [failed, setFailed] = useState<string | null>(null);
  const box = fill ? styles.fill : size === undefined ? styles.large : [styles.sized, { width: size, height: size }];
  // A small box has no room for words.
  const small = fill || size !== undefined;

  if (source === undefined) {
    return (
      <View style={[styles.placeholder, box]}>
        <ActivityIndicator />
      </View>
    );
  }
  if (source === null || failed === source.uri) {
    return (
      <View accessible accessibilityLabel={`${label} not available`} style={[styles.placeholder, box]}>
        {!small ? (
          <Text variant="footnote" tone="muted" style={styles.gone}>
            Photo not available
          </Text>
        ) : (
          <Text tone="muted">–</Text>
        )}
      </View>
    );
  }
  return (
    <Image
      source={source}
      contentFit="cover"
      accessible
      accessibilityLabel={label}
      onError={() => setFailed(source.uri)}
      style={[styles.placeholder, box]}
    />
  );
}

export function SavedPhotos({ photos }: { photos: readonly FoodPhoto[] }) {
  const styles = useStyles();
  if (photos.length === 0) return null;
  return (
    <View style={styles.saved}>
      {photos.map((photo, index) => (
        <View key={photo.id} style={styles.cell}>
          <SavedPhoto photo={photo} label={`Meal photo ${index + 1}`} />
        </View>
      ))}
    </View>
  );
}

const useStyles = createStyles(({ colors }) => ({
  strip: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs },
  holder: { width: 84, height: 84, justifyContent: 'flex-end' },
  thumb: { width: 72, height: 72, borderRadius: theme.radius.sm, backgroundColor: colors.fill },
  remove: { position: 'absolute', top: 0, right: 0, width: 44, height: 44, alignItems: 'flex-end' },
  badge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.fill,
    borderWidth: 1.5,
    borderColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
  saved: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: theme.spacing.sm },
  cell: { width: '48.5%' },
  large: { width: '100%', aspectRatio: 1 },
  // A thumbnail in a row.
  sized: { borderRadius: theme.radius.tile },
  // The holder rounds its own corners.
  fill: { width: '100%', height: '100%', borderRadius: 0 },
  placeholder: {
    borderRadius: theme.radius.sm,
    backgroundColor: colors.fill,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  gone: { textAlign: 'center', padding: theme.spacing.sm },
}));
