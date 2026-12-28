import { usePreventRemove, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Alert, Linking, View } from 'react-native';
import { newId } from '@/core/offline/ids';
import { useOnline } from '@/core/offline/useOnline';
import { discardPhotos } from '@/core/photos/photoCache';
import { pickPhotos, recoverPhotos, takePhoto } from '@/core/photos/pickPhotos';
import type { PreparedPhoto } from '@/core/photos/preparePhoto';
import { ConsentNotice } from '@/modules/food/components/ConsentNotice';
import { FormProblem, MealForm, useMealForm } from '@/modules/food/components/MealForm';
import { PhotoStrip } from '@/modules/food/components/PhotoStrip';
import { MAX_PHOTOS } from '@/modules/food/config';
import { draftOf, MAX_NOTE } from '@/modules/food/draft';
import { useEstimate } from '@/modules/food/hooks/useEstimate';
import { useFoodSettings, useFoodSettingsActions } from '@/modules/food/hooks/useFoodSettings';
import { useMealActions } from '@/modules/food/hooks/useMealActions';
import { CAMERA_DENIED, ESTIMATE_MESSAGES, OFFLINE_MESSAGE, PICK_FAILED, SAVE_FAILED } from '@/modules/food/messages';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { LinkButton } from '@/ui/LinkButton';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { createStyles, theme, useTheme } from '@/ui/theme';
import { useLargeText } from '@/ui/useLargeText';

export function AddMeal() {
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const large = useLargeText();
  const online = useOnline();
  const settings = useFoodSettings();
  const { setPhotoConsent } = useFoodSettingsActions();
  const { addMeal } = useMealActions();
  const { running, estimate, cancel } = useEstimate();
  const form = useMealForm(() => []);

  const [photos, setPhotos] = useState<PreparedPhoto[]>([]);
  const [note, setNote] = useState('');
  const [picking, setPicking] = useState(false);
  const [pickProblem, setPickProblem] = useState<'denied' | 'failed' | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [askingConsent, setAskingConsent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<'saved' | 'discarded' | null>(null);

  // Refs, because presses and late answers must see what is true now, not at the last render.
  const held = useRef<PreparedPhoto[]>([]);
  const picker = useRef(false);
  const save = useRef(false);
  const gone = useRef(false);

  const holdPhotos = (next: PreparedPhoto[]) => {
    held.current = next;
    setPhotos(next);
  };

  /** Adds what the picker brought, or deletes what there is no place for. */
  const receive = (incoming: PreparedPhoto[]) => {
    const room = gone.current || save.current ? 0 : MAX_PHOTOS - held.current.length;
    discardPhotos(incoming.slice(room));
    if (room > 0 && incoming.length > 0) holdPhotos([...held.current, ...incoming.slice(0, room)]);
  };
  const receiveRef = useRef(receive);

  useEffect(() => {
    gone.current = false;
    // Android may have closed the app while the camera was open.
    void recoverPhotos().then((found) => receiveRef.current(found));
    return () => {
      gone.current = true;
      // While saving, the photos are still being copied. `addMeal` deletes them itself.
      if (!save.current) discardPhotos(held.current);
    };
  }, []);

  const add = async (source: 'camera' | 'library') => {
    if (picker.current || save.current) return;
    picker.current = true;
    setPicking(true);
    setPickProblem(null);
    const result = source === 'camera' ? await takePhoto() : await pickPhotos(MAX_PHOTOS - held.current.length);
    picker.current = false;
    if (result.ok) receive(result.photos);
    if (gone.current) return;
    setPicking(false);
    if (!result.ok && result.reason !== 'canceled') setPickProblem(result.reason);
  };

  const removePhoto = (photo: PreparedPhoto) => {
    holdPhotos(held.current.filter(({ id }) => id !== photo.id));
    discardPhotos([photo]);
  };

  const send = async () => {
    setFailure(null);
    setSaveError(null);
    const result = await estimate(held.current, note.trim());
    if (!result) return;
    if (!result.ok) {
      const message = ESTIMATE_MESSAGES[result.reason];
      setFailure(message);
      form.startTyping();
      AccessibilityInfo.announceForAccessibility(message);
      return;
    }
    form.replace(result.items.map((item) => draftOf({ ...item, id: newId(), isEstimate: true })));
    const count = result.items.length;
    AccessibilityInfo.announceForAccessibility(`Estimate ready. ${count} ${count === 1 ? 'food' : 'foods'}.`);
  };

  const sendOrAskConsent = () => {
    // Nothing is sent before it is known whether the user has agreed to it.
    if (!settings.data) return;
    if (!settings.data.photoConsentAt) setAskingConsent(true);
    else void send();
  };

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
    if (!items) return;
    save.current = true;
    setSaving(true);
    setSaveError(null);
    const result = await addMeal({ note, items, photos: held.current }).catch(() => ({ ok: false as const, message: SAVE_FAILED }));
    if (result.ok) {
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

  const unsaved = photos.length > 0 || note.trim() !== '' || form.filled.length > 0;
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

  const locked = running || saving;
  const typing = form.drafts.length > 0 || !online;
  const message = !online ? OFFLINE_MESSAGE : failure;
  const estimatedBefore = form.drafts.some((draft) => draft.original?.isEstimate);
  const settingsFailed = !settings.data && (settings.isError || settings.fetchStatus === 'paused');

  const estimateButton = (variant: 'primary' | 'ghost') => (
    <>
      <Button
        title={estimatedBefore ? 'Estimate again' : 'Estimate'}
        variant={variant}
        disabled={photos.length === 0 || !online || locked || picking || !settings.data}
        onPress={askToEstimate}
      />
      {settingsFailed && online ? (
        <>
          <Text variant="footnote" tone="muted" style={styles.center}>
            Couldn’t check your settings.
          </Text>
          <LinkButton title="Retry" centered onPress={() => void settings.refetch()} />
        </>
      ) : null}
    </>
  );

  return (
    <Screen keyboard>
      <Card>
        <Text variant="label">Photos</Text>
        {photos.length > 0 ? (
          <PhotoStrip photos={photos} onRemove={locked ? undefined : removePhoto} />
        ) : (
          <Text variant="footnote" tone="muted">
            Up to 4: the meal from another angle, or a label.
          </Text>
        )}
        {photos.length >= MAX_PHOTOS ? (
          <Text variant="footnote" tone="muted">
            4 of 4 photos
          </Text>
        ) : (
          <View style={[styles.sources, large && styles.stacked]}>
            <View style={!large && styles.source}>
              <Button title="Camera" variant="ghost" disabled={locked || picking} onPress={() => void add('camera')} />
            </View>
            <View style={!large && styles.source}>
              <Button title="Library" variant="ghost" disabled={locked || picking} onPress={() => void add('library')} />
            </View>
          </View>
        )}
        {picking ? <ActivityIndicator accessibilityLabel="Adding photos" color={colors.textMuted} /> : null}
      </Card>

      {pickProblem ? (
        <Card>
          <Text>{pickProblem === 'denied' ? CAMERA_DENIED : PICK_FAILED}</Text>
          {pickProblem === 'denied' ? <LinkButton title="Open Settings" onPress={() => void Linking.openSettings()} /> : null}
        </Card>
      ) : null}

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

      {running ? (
        <Card>
          <ActivityIndicator color={colors.textMuted} />
          <Text variant="headline" style={styles.center} accessibilityLiveRegion="polite">
            Estimating…
          </Text>
          <Text variant="footnote" tone="muted" style={styles.center}>
            This can take 15 seconds or more.
          </Text>
          <Button title="Cancel" variant="ghost" onPress={cancel} />
        </Card>
      ) : !typing ? (
        <View style={styles.actions}>
          {estimateButton('primary')}
          {photos.length === 0 ? (
            <Text variant="footnote" tone="muted" style={styles.center}>
              Add a photo to get an estimate.
            </Text>
          ) : null}
          <LinkButton title="Enter it myself" centered onPress={form.startTyping} />
        </View>
      ) : (
        <>
          {message ? (
            <>
              <Card>
                <Text>{message}</Text>
              </Card>
              <View style={styles.actions}>{estimateButton('ghost')}</View>
            </>
          ) : null}
          <MealForm
            form={form}
            hint={estimatedBefore ? 'Estimated from your photos. Check the foods before you save.' : undefined}
          />
          <View style={styles.actions}>
            <FormProblem form={form} />
            {saveError ? (
              <Text variant="footnote" tone="danger">
                {saveError}
              </Text>
            ) : null}
            <Button title="Save" loading={saving} disabled={picking} onPress={() => void submit()} />
            {!message && photos.length > 0 ? estimateButton('ghost') : null}
          </View>
        </>
      )}

      <ConsentNotice
        visible={askingConsent}
        onAgree={() => {
          setAskingConsent(false);
          setPhotoConsent(true);
          void send();
        }}
        onDecline={() => {
          setAskingConsent(false);
          form.startTyping();
        }}
        onDismiss={() => setAskingConsent(false)}
      />
    </Screen>
  );
}

const useStyles = createStyles(() => ({
  sources: { flexDirection: 'row', gap: theme.spacing.sm },
  stacked: { flexDirection: 'column' },
  source: { flex: 1 },
  actions: { gap: theme.spacing.sm },
  center: { textAlign: 'center' },
}));
