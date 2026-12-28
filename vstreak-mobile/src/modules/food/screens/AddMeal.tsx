import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Alert, Linking, Pressable, View } from 'react-native';
import { MealExpenseValueOf, type MealExpenseValue } from '@/core/money/mealExpense';
import { newId } from '@/core/offline/ids';
import { useOnline } from '@/core/offline/useOnline';
import { discardPhotos } from '@/core/photos/photoCache';
import { pickPhotos, recoverPhotos, takePhoto } from '@/core/photos/pickPhotos';
import type { PreparedPhoto } from '@/core/photos/preparePhoto';
import { Analyzing } from '@/modules/food/components/Analyzing';
import { CaptureDock } from '@/modules/food/components/CaptureDock';
import { ConsentNotice } from '@/modules/food/components/ConsentNotice';
import { FormProblem, formItems, MealForm, useMealForm } from '@/modules/food/components/MealForm';
import { CloseButton, PhotoHero } from '@/modules/food/components/PhotoHero';
import { PriceField, PriceProblem, usePriceField } from '@/modules/food/components/PriceField';
import { PhotoStrip } from '@/modules/food/components/PhotoStrip';
import { TotalCard } from '@/modules/food/components/TotalCard';
import { MAX_PHOTOS } from '@/modules/food/config';
import { mealName } from '@/modules/food/describe';
import { draftOf, MAX_NOTE } from '@/modules/food/draft';
import type { EstimateFailure } from '@/modules/food/estimate';
import { acceptHandOver, handedOver } from '@/modules/food/handoff';
import { useEstimate } from '@/modules/food/hooks/useEstimate';
import { useFoodSettings, useFoodSettingsActions } from '@/modules/food/hooks/useFoodSettings';
import { useMealActions } from '@/modules/food/hooks/useMealActions';
import {
  CAMERA_DENIED,
  ESTIMATE_MESSAGES,
  NOT_ESTIMATED,
  OFFLINE_MESSAGE,
  PICK_FAILED,
  SAVE_FAILED,
} from '@/modules/food/messages';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { LinkButton } from '@/ui/LinkButton';
import { List } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { createStyles, theme, useTheme } from '@/ui/theme';
import { useLargeText } from '@/ui/useLargeText';

// The screen hides the tab bar and has no header, so every inset is its own.
const EDGES = ['top', 'right', 'bottom', 'left'] as const;

/**
 * From a photo to a saved meal. What is shown follows from what there is: nothing yet, a photo being
 * estimated, a photo without an estimate, or foods to check.
 */
export function AddMeal() {
  return <MealExpenseValueOf mealId={null}>{(expense) => <AddMealFlow expense={expense} />}</MealExpenseValueOf>;
}

function AddMealFlow({ expense }: { expense: MealExpenseValue | undefined }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const large = useLargeText();
  const online = useOnline();
  const settings = useFoodSettings();
  const { setPhotoConsent } = useFoodSettingsActions();
  const { addMeal } = useMealActions();
  const { running, sent, estimate, cancel } = useEstimate();
  const form = useMealForm(() => []);
  const price = usePriceField(expense);

  const [photos, setPhotos] = useState<PreparedPhoto[]>(handedOver);
  // A photo has just arrived and is estimated as soon as that is possible.
  const [arrived, setArrived] = useState(() => photos.length > 0);
  const [note, setNote] = useState('');
  const [picking, setPicking] = useState(false);
  const [pickProblem, setPickProblem] = useState<'denied' | 'failed' | null>(null);
  const [failure, setFailure] = useState<EstimateFailure | null>(null);
  const [askingConsent, setAskingConsent] = useState(false);
  const [refining, setRefining] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<'saved' | 'discarded' | null>(null);

  // Refs, because presses and late answers must see what is true now, not at the last render.
  const held = useRef(photos);
  const picker = useRef(false);
  const save = useRef(false);
  const gone = useRef(false);

  const holdPhotos = (next: PreparedPhoto[]) => {
    held.current = next;
    setPhotos(next);
  };

  /** Adds what the picker brought, or deletes what there is no place for. `retake` swaps out what was there. */
  const receive = (incoming: PreparedPhoto[], retake = false) => {
    if (incoming.length === 0) return;
    const open = !gone.current && !save.current;
    const kept = retake && open ? [] : held.current;
    const room = open ? MAX_PHOTOS - kept.length : 0;
    discardPhotos(incoming.slice(room));
    if (room <= 0) return;
    if (retake) discardPhotos(held.current);
    // The first photo of a meal is estimated at once. Later ones wait for "Estimate again".
    if (kept.length === 0) {
      setArrived(true);
      setFailure(null);
    }
    holdPhotos([...kept, ...incoming.slice(0, room)]);
  };
  const receiveRef = useRef(receive);

  useEffect(() => {
    gone.current = false;
    acceptHandOver();
    // Android may have closed the app while the camera was open.
    void recoverPhotos().then((found) => receiveRef.current(found));
    return () => {
      gone.current = true;
      // While saving, the photos are still being copied. `addMeal` deletes them itself.
      if (!save.current) discardPhotos(held.current);
    };
  }, []);

  const startTyping = () => {
    setArrived(false);
    setFailure(null);
    form.startTyping();
  };
  const startTypingRef = useRef(startTyping);
  useEffect(() => {
    if (mode === 'type') startTypingRef.current();
  }, [mode]);

  const add = async (source: 'camera' | 'library', retake = false) => {
    if (picker.current || save.current) return;
    picker.current = true;
    setPicking(true);
    setPickProblem(null);
    const limit = retake ? MAX_PHOTOS : MAX_PHOTOS - held.current.length;
    const result = source === 'camera' ? await takePhoto() : await pickPhotos(limit);
    picker.current = false;
    if (result.ok) receive(result.photos, retake);
    if (gone.current) return;
    setPicking(false);
    if (!result.ok && result.reason !== 'canceled') setPickProblem(result.reason);
  };

  const removePhoto = (photo: PreparedPhoto) => {
    holdPhotos(held.current.filter(({ id }) => id !== photo.id));
    discardPhotos([photo]);
  };

  const send = async () => {
    setArrived(false);
    setFailure(null);
    setSaveError(null);
    const result = await estimate(held.current, note.trim());
    if (!result) return;
    if (!result.ok) {
      setFailure(result.reason);
      AccessibilityInfo.announceForAccessibility(ESTIMATE_MESSAGES[result.reason]);
      return;
    }
    form.replace(result.items.map((item) => draftOf({ ...item, id: newId(), isEstimate: true })));
    setRefining(false);
    const count = result.items.length;
    AccessibilityInfo.announceForAccessibility(`Estimate ready. ${count} ${count === 1 ? 'food' : 'foods'}.`);
  };

  const sendOrAskConsent = () => {
    // Nothing is sent before it is known whether the user has agreed to it.
    if (!settings.data) return;
    if (!settings.data.photoConsentAt) {
      setArrived(false);
      setAskingConsent(true);
    } else void send();
  };

  const sendRef = useRef(sendOrAskConsent);
  useEffect(() => {
    sendRef.current = sendOrAskConsent;
  });
  const known = settings.data !== undefined;
  const filled = form.filled.length;
  useEffect(() => {
    if (!arrived || photos.length === 0) return;
    // Offline, or with foods already typed, it is left to the user.
    if (!online || filled > 0) setArrived(false);
    else if (known) sendRef.current();
  }, [arrived, photos, online, filled, known]);

  const askToEstimate = () => {
    if (form.filled.length === 0) {
      sendOrAskConsent();
      return;
    }
    // Asked before the notice: an alert shown while a sheet is closing may not appear.
    Alert.alert('Replace these foods?', 'The new estimate replaces the foods in this meal, with your changes.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Replace', style: 'destructive', onPress: sendOrAskConsent },
    ]);
  };

  const submit = async () => {
    if (save.current || picker.current) return;
    const items = form.read();
    // Both are read, so that both say what is wrong.
    const priced = price.read();
    if (!items || !priced.ok) return;
    save.current = true;
    setSaving(true);
    setSaveError(null);
    const result = await addMeal({ note, items, photos: held.current }).catch(() => ({ ok: false as const, message: SAVE_FAILED }));
    if (result.ok) {
      if (expense && priced.change !== undefined) {
        const { id, localDate } = result.meal;
        const kept = expense.save({ id, localDate, title: mealName(items) }, priced.change);
        // The meal is saved, so the form must not be saved a second time.
        if (!kept.ok) Alert.alert('Meal saved without its price', kept.message);
      }
      setLeaving('saved');
      return;
    }
    save.current = false;
    if (gone.current) {
      discardPhotos(held.current);
      return;
    }
    setSaving(false);
    setSaveError(result.message);
    AccessibilityInfo.announceForAccessibility(result.message);
  };

  const unsaved = photos.length > 0 || note.trim() !== '' || form.filled.length > 0 || price.unsaved;
  const allowLeaving = usePreventRemove(unsaved && leaving === null, ({ repeat }) => {
    if (save.current) return;
    Alert.alert('Discard this meal?', 'It has not been saved.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          setLeaving('discarded');
          repeat();
        },
      },
    ]);
  });

  // Only after the render that switched the guard off.
  useEffect(() => {
    if (leaving !== 'saved') return;
    allowLeaving();
    router.back();
  }, [leaving, allowLeaving, router]);

  const close = () => router.back();
  const settingsFailed = !settings.data && (settings.isError || settings.fetchStatus === 'paused');
  // Once there are foods the form stays, also when the last one is removed.
  const [hadFoods, setHadFoods] = useState(false);
  if (form.drafts.length > 0 && !hadFoods) setHadFoods(true);
  const hasFoods = hadFoods || form.drafts.length > 0;
  const photo: PreparedPhoto | undefined = photos[0];
  const message = !online ? OFFLINE_MESSAGE : failure ? ESTIMATE_MESSAGES[failure] : null;

  const retrySettings =
    settingsFailed && online ? (
      <>
        <Text variant="footnote" tone="muted" style={styles.center}>
          Couldn’t check your settings.
        </Text>
        <LinkButton title="Retry" centered onPress={() => void settings.refetch()} />
      </>
    ) : null;

  const pickCard = pickProblem ? (
    <Card>
      <Text>{pickProblem === 'denied' ? CAMERA_DENIED : PICK_FAILED}</Text>
      {pickProblem === 'denied' ? (
        <>
          <LinkButton title="Open Settings" onPress={() => void Linking.openSettings()} />
          <LinkButton title="Choose from library" onPress={() => void add('library', !hasFoods)} />
        </>
      ) : null}
    </Card>
  ) : null;

  const view = () => {
    // About to be sent counts as analyzing, so that nothing else flashes up first.
    if (photo && (running || (arrived && online && !settingsFailed && filled === 0))) {
      return (
        <Analyzing
          photo={photo}
          sent={running && sent}
          onCancel={() => {
            setArrived(false);
            cancel();
          }}
        />
      );
    }

    if (!hasFoods && !photo) {
      return (
        <Screen edges={EDGES}>
          <CloseButtonRow onClose={close} />
          <Text variant="largeTitle" accessibilityRole="header">
            Add meal
          </Text>
          <Text tone="muted">
            {online ? 'Take a photo of your plate. You check the estimate before anything is saved.' : OFFLINE_MESSAGE}
          </Text>
          {pickCard}
          <CaptureDock busy={picking} onCamera={() => void add('camera')} onLibrary={() => void add('library')} onType={startTyping} />
        </Screen>
      );
    }

    const heroHeight = large || refining ? 168 : 232;

    if (!hasFoods && photo) {
      const retake = online && (failure === 'no_food' || failure === 'invalid_request');
      const exhausted = online && failure === 'limit_reached';
      const typeInstead = (variant: 'primary' | 'ghost') => <Button title="Enter it myself" variant={variant} onPress={startTyping} />;
      const problemIcon = !online
        ? 'cloud-offline-outline'
        : exhausted
          ? 'time-outline'
          : failure
            ? 'alert-circle-outline'
            : 'camera-outline';
      const estimateAgain = (title: string, variant: 'primary' | 'ghost') => (
        <Button title={title} variant={variant} disabled={!online || !settings.data || picking} onPress={askToEstimate} />
      );
      return (
        <Screen edges={EDGES}>
          <PhotoHero photo={photo} height={heroHeight} onClose={close} />
          <Card style={styles.lift}>
            <View style={[styles.banner, large && styles.stacked]}>
              <View style={styles.sign}>
                <Ionicons name={problemIcon} size={22} color={colors.text} />
              </View>
              <Text style={!large && styles.grow}>{message ?? NOT_ESTIMATED}</Text>
            </View>
          </Card>
          {pickCard}
          <View style={styles.actions}>
            {!online ? (
              <>
                {typeInstead('primary')}
                {estimateAgain('Try again', 'ghost')}
              </>
            ) : exhausted ? (
              typeInstead('primary')
            ) : retake ? (
              <>
                <Button title="Retake photo" loading={picking} onPress={() => void add('camera', true)} />
                {typeInstead('ghost')}
              </>
            ) : (
              <>
                {estimateAgain(failure ? 'Try again' : 'Estimate', 'primary')}
                {typeInstead('ghost')}
              </>
            )}
            {retrySettings}
          </View>
          <Text variant="footnote" tone="muted" style={styles.center}>
            Your photo is kept until you save or close.
          </Text>
        </Screen>
      );
    }

    const locked = saving;
    const estimatedBefore = form.drafts.some((draft) => draft.original?.isEstimate);
    // After a failure the way to try again is in view.
    const refineOpen = refining || failure !== null;
    const items = formItems(form);
    const refineTitle = estimatedBefore ? 'Add a note or photo and re-estimate' : 'Estimate from a photo';

    return (
      <Screen
        keyboard
        edges={EDGES}
        footer={
          <View style={styles.footer}>
            <FormProblem form={form} />
            <PriceProblem field={price} />
            {saveError ? (
              <Text variant="footnote" tone="danger">
                {saveError}
              </Text>
            ) : null}
            <Button title="Save meal" loading={saving} disabled={picking} onPress={() => void submit()} />
          </View>
        }
      >
        {photo ? <PhotoHero photo={photo} height={heroHeight} onClose={close} /> : <CloseButtonRow onClose={close} />}
        {estimatedBefore && items.length > 0 ? (
          <TotalCard hero title="This meal" items={items} style={photo ? styles.lift : undefined} />
        ) : (
          <Text variant="title" accessibilityRole="header">
            Enter it yourself
          </Text>
        )}
        {message && photos.length > 0 ? (
          <Card>
            <Text>{message}</Text>
          </Card>
        ) : null}
        <MealForm
          form={form}
          total={false}
          portions
          hint={estimatedBefore ? 'Check these before you save. Tap one to change it.' : undefined}
        />
        {expense ? <PriceField field={price} disabled={locked} /> : null}
        {refineOpen ? (
          <Card>
            <Text variant="headline" accessibilityRole="header">
              {estimatedBefore ? 'Improve the estimate' : 'Estimate from a photo'}
            </Text>
            <TextField
              label="Note (optional)"
              value={note}
              onChangeText={setNote}
              placeholder="For example: cooked in two spoons of oil"
              multiline
              maxLength={MAX_NOTE}
              autoCapitalize="sentences"
              autoCorrect
              editable={!locked}
            />
            {photos.length > 0 ? <PhotoStrip photos={photos} onRemove={locked ? undefined : removePhoto} /> : null}
            {photos.length >= MAX_PHOTOS ? (
              <Text variant="footnote" tone="muted">
                4 of 4 photos
              </Text>
            ) : (
              <View style={styles.sources}>
                <SourceButton icon="camera-outline" label="Take photo" disabled={locked || picking} onPress={() => void add('camera')} />
                <SourceButton icon="images-outline" label="Library" disabled={locked || picking} onPress={() => void add('library')} />
              </View>
            )}
            {picking ? <ActivityIndicator accessibilityLabel="Adding photos" color={colors.textMuted} /> : null}
            {pickCard}
            <Text variant="footnote" tone="muted">
              Up to 4 photos: another angle, or a label. Uses one of today’s estimates.
            </Text>
            <Button
              title={estimatedBefore ? 'Estimate again' : 'Estimate'}
              variant="ghost"
              // Today's estimates are used up, so asking again cannot work.
              disabled={photos.length === 0 || !online || failure === 'limit_reached' || locked || picking || !settings.data}
              onPress={askToEstimate}
            />
            {retrySettings}
          </Card>
        ) : (
          <List>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={refineTitle}
              onPress={() => setRefining(true)}
              style={({ pressed }) => [styles.refine, pressed && styles.pressed]}
            >
              <Ionicons name="add" size={22} color={colors.tint} />
              <Text tone="accent" style={styles.grow}>
                {refineTitle}
              </Text>
            </Pressable>
          </List>
        )}
      </Screen>
    );
  };

  const consent = (
    <ConsentNotice
      visible={askingConsent}
      onAgree={() => {
        setAskingConsent(false);
        setPhotoConsent(true);
        void send();
      }}
      onDecline={() => {
        setAskingConsent(false);
        startTyping();
      }}
      onDismiss={() => setAskingConsent(false)}
    />
  );

  return (
    <>
      {view()}
      {consent}
    </>
  );
}

/** Where there is no photo to lie over. */
function CloseButtonRow({ onClose }: { onClose: () => void }) {
  const styles = useStyles();
  return (
    <View style={styles.closeRow}>
      <CloseButton onPress={onClose} />
    </View>
  );
}

function SourceButton({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.source, (pressed || disabled) && styles.pressed]}
    >
      <Ionicons name={icon} size={22} color={colors.tint} />
      <Text variant="footnote" tone="accent" style={styles.center}>
        {label}
      </Text>
    </Pressable>
  );
}

const useStyles = createStyles(({ colors }) => ({
  closeRow: { flexDirection: 'row' },
  banner: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.sm },
  stacked: { flexDirection: 'column' },
  sign: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
  actions: { gap: theme.spacing.sm },
  center: { textAlign: 'center' },
  // The total rides up over the photo.
  lift: { marginTop: -44 },
  sources: { flexDirection: 'row', gap: theme.spacing.sm },
  source: {
    flex: 1,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xs,
    padding: theme.spacing.sm,
    borderRadius: theme.radius.md,
    backgroundColor: colors.fill,
  },
  refine: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
  },
  pressed: { opacity: 0.6 },
  footer: {
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.gutter,
    paddingVertical: theme.spacing.sm,
    borderTopWidth: 0.5,
    borderTopColor: colors.separator,
  },
}));
