import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Linking, Pressable, View } from 'react-native';
import { longDate, resolveTimeZone } from '@/core/dates';
import { href } from '@/core/href';
import { discardPhotos } from '@/core/photos/photoCache';
import { pickPhotos, recoverPhotos, takePhoto } from '@/core/photos/pickPhotos';
import type { PreparedPhoto } from '@/core/photos/preparePhoto';
import { useProfile } from '@/core/profile/profile';
import { useToday } from '@/core/useToday';
import { DayHero } from '@/modules/food/components/DayHero';
import { MealRow } from '@/modules/food/components/MealRow';
import { MAX_PHOTOS } from '@/modules/food/config';
import { handOver } from '@/modules/food/handoff';
import { useFoodDay } from '@/modules/food/hooks/useFoodDay';
import { useFoodLoad } from '@/modules/food/hooks/useFoodLoad';
import { useFoodSettings } from '@/modules/food/hooks/useFoodSettings';
import { CAMERA_DENIED_HELP, CAMERA_DENIED_TITLE, PICK_FAILED } from '@/modules/food/messages';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon, icons } from '@/ui/Icon';
import { LinkButton } from '@/ui/LinkButton';
import { List } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { ScreenHeader } from '@/ui/ScreenHeader';
import { SectionHeader } from '@/ui/SectionHeader';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';
import { useLargeText } from '@/ui/useLargeText';

/** Takes or picks the photo here, so that the camera opens with no screen in between. */
function useCapture(add: (mode?: 'type') => void) {
  const [busy, setBusy] = useState(false);
  const picker = useRef(false);
  const gone = useRef(false);

  const receive = (photos: PreparedPhoto[]) => {
    if (photos.length === 0) return;
    if (gone.current) {
      discardPhotos(photos);
      return;
    }
    handOver(photos);
    add();
  };
  const receiveRef = useRef(receive);

  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
    };
  }, []);

  // Android may have closed the app while the camera was open. Only for the screen in view.
  const recovered = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (recovered.current) return;
      recovered.current = true;
      void recoverPhotos().then((found) => receiveRef.current(found));
    }, []),
  );

  const capture = async (source: 'camera' | 'library') => {
    if (picker.current) return;
    picker.current = true;
    setBusy(true);
    const result = source === 'camera' ? await takePhoto() : await pickPhotos(MAX_PHOTOS);
    picker.current = false;
    if (result.ok) receive(result.photos);
    if (gone.current) return;
    setBusy(false);
    if (result.ok || result.reason === 'canceled') return;
    if (result.reason === 'failed') {
      Alert.alert(PICK_FAILED);
      return;
    }
    Alert.alert(CAMERA_DENIED_TITLE, CAMERA_DENIED_HELP, [
      { text: 'Choose from library', onPress: () => void capture('library') },
      { text: 'Open Settings', onPress: () => void Linking.openSettings() },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  return { busy, capture };
}

export function FoodHome() {
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const large = useLargeText();
  const { today } = useToday();
  const day = useFoodDay();
  const { data: settings } = useFoodSettings();
  const { data: profile } = useProfile();
  const load = useFoodLoad();
  const timeZone = resolveTimeZone(profile?.timezone);
  const open = (path: string) => router.push(href(path));
  const add = (mode?: 'type') => open(mode ? `/food/add?mode=${mode}` : '/food/add');
  const { busy, capture } = useCapture(add);
  const targets = () => open('/food/targets');

  // At large text the actions scroll with the page: pinned, they would cover half of the screen.
  const actions = (
    <View style={[styles.actions, !large && styles.pinned]}>
      {busy ? (
        <Text variant="footnote" tone="muted" accessibilityLiveRegion="polite" style={styles.center}>
          Preparing your photo…
        </Text>
      ) : null}
      <Button
        title="Take a photo"
        accessibilityLabel="Take a photo of your meal"
        icon={icons.camera}
        loading={busy}
        onPress={() => void capture('camera')}
      />
      <View style={styles.others}>
        <LinkButton title="Library" disabled={busy} onPress={() => void capture('library')} />
        <LinkButton title="Enter it myself" disabled={busy} onPress={() => add('type')} />
        {/* Without a calorie target the card above offers to set one, so there is no second way here. */}
        {day && settings?.kcalTarget === null ? null : <LinkButton title="Targets" onPress={targets} />}
      </View>
    </View>
  );

  return (
    <Screen footer={large ? undefined : actions}>
      <ScreenHeader
        eyebrow={today === null ? undefined : longDate(today)}
        title="Food"
        onProfile={() => router.push(href('/settings'))}
      />

      {day ? <DayHero meals={day.meals} settings={settings} onSetTarget={targets} /> : null}
      {day ? <Button title="What should I eat?" variant="ghost" onPress={() => open('/food/suggest')} /> : null}
      {large ? actions : null}

      {!day ? (
        load.failed ? (
          <Card>
            <Text tone="muted">Couldn’t load your food. Check your connection.</Text>
            <Button title="Retry" variant="ghost" onPress={load.retry} />
          </Card>
        ) : (
          <View accessible accessibilityLabel="Loading your meals" style={styles.section}>
            <View style={[styles.skeleton, styles.skeletonFigure]} />
            <View style={[styles.skeleton, styles.skeletonList]} />
            <Text variant="footnote" tone="muted">
              Loading your meals…
            </Text>
          </View>
        )
      ) : day.meals.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title="Meals" note={`${day.meals.length} today`} />
          <List>
            {[...day.meals]
              .sort((a, b) => b.eatenAt.localeCompare(a.eatenAt))
              .map((meal) => (
                <MealRow key={meal.id} meal={meal} timeZone={timeZone} onPress={() => open(`/food/meal/${meal.id}`)} />
              ))}
          </List>
        </View>
      ) : (
        <Card style={styles.empty}>
          <Icon icon={icons.camera} size={36} color={colors.text} />
          <Text variant="headline" style={styles.center}>
            No meals yet today
          </Text>
          <Text variant="footnote" tone="muted" style={styles.center}>
            Take a photo of your plate. You get calories and protein to check before anything is saved.
          </Text>
        </Card>
      )}
    </Screen>
  );
}

const useStyles = createStyles(({ colors }) => ({
  actions: { gap: theme.spacing.xs },
  // In the page, its padding is already there.
  pinned: { paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm },
  others: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-around', columnGap: theme.spacing.md },
  section: { gap: theme.spacing.sm },
  skeleton: { borderRadius: theme.radius.lg, backgroundColor: colors.fill },
  skeletonFigure: { height: 200 },
  skeletonList: { height: 200 },
  empty: { alignItems: 'center', padding: theme.spacing.lg },
  center: { textAlign: 'center' },
}));
