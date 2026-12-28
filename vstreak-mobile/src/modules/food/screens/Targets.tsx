import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import { bodyweightOn } from '@/core/body/bodyweight';
import { useBodyMeasurements } from '@/core/body/useBodyMeasurements';
import { href } from '@/core/href';
import { amount } from '@/modules/food/draft';
import { useFoodSettings, useFoodSettingsActions } from '@/modules/food/hooks/useFoodSettings';
import { NOTICE, NOTICE_TITLE, SUGGESTION_NOTE } from '@/modules/food/messages';
import { suggestTargets, validateTargets } from '@/modules/food/targets';
import type { FoodSettings } from '@/modules/food/types';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { LinkButton } from '@/ui/LinkButton';
import { Screen } from '@/ui/Screen';
import { SectionHeader } from '@/ui/SectionHeader';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { createStyles, theme } from '@/ui/theme';

export function Targets() {
  const settings = useFoodSettings();
  if (settings.data) return <TargetsForm settings={settings.data} />;
  // No empty fields before the targets are known: saving them would erase the stored ones.
  const failed = settings.isError || settings.fetchStatus === 'paused';
  return (
    <Screen>
      {failed ? (
        <Card>
          <Text tone="muted">Couldn’t load your targets. Check your connection.</Text>
          <Button title="Retry" variant="ghost" onPress={() => void settings.refetch()} />
        </Card>
      ) : (
        <Text tone="muted">Loading…</Text>
      )}
    </Screen>
  );
}

// Larger than any target, so that the range message comes from `validateTargets`.
const ANY = Number.MAX_SAFE_INTEGER;
const shown = (value: number | null) => (value === null ? '' : String(value));

/** The typed target: null for none, and a number no range allows when it cannot be read. */
function parsed(text: string): number | null {
  const value = amount(text, ANY);
  return value === undefined ? -1 : value;
}

function TargetsForm({ settings }: { settings: FoodSettings }) {
  const styles = useStyles();
  const router = useRouter();
  const { saveTargets, setPhotoConsent } = useFoodSettingsActions();
  const { data: measurements } = useBodyMeasurements();
  // The latest entry, whatever its date.
  const weight = measurements ? bodyweightOn(measurements, '9999-12-31') : undefined;

  // Filled in once: a later fetch must not overwrite what is being typed.
  const [kcal, setKcal] = useState(() => shown(settings.kcalTarget));
  const [protein, setProtein] = useState(() => shown(settings.proteinTargetG));
  const [errors, setErrors] = useState<{ kcal?: string; protein?: string; form?: string }>({});
  const [suggested, setSuggested] = useState(false);
  const saved = useRef(false);

  const suggest = () => {
    if (weight === undefined || weight === null) return;
    const targets = suggestTargets(weight);
    setKcal(String(targets.kcalTarget));
    setProtein(String(targets.proteinTargetG));
    setErrors({});
    setSuggested(true);
    AccessibilityInfo.announceForAccessibility(
      `Suggested ${targets.kcalTarget} kcal and ${targets.proteinTargetG} g protein, not saved yet.`,
    );
  };

  const save = () => {
    if (saved.current) return;
    const kcalTarget = parsed(kcal);
    const proteinTarget = parsed(protein);
    const problems = {
      kcal: validateTargets(kcalTarget, null) ?? undefined,
      protein: validateTargets(null, proteinTarget) ?? undefined,
    };
    setErrors(problems);
    if (problems.kcal || problems.protein) {
      AccessibilityInfo.announceForAccessibility([problems.kcal, problems.protein].filter(Boolean).join(' '));
      return;
    }
    const result = saveTargets(kcalTarget, proteinTarget);
    if (!result.ok) {
      setErrors({ form: result.message });
      return;
    }
    saved.current = true;
    router.back();
  };

  return (
    <Screen keyboard>
      <Card>
        <TextField
          label="Daily calories (kcal)"
          value={kcal}
          onChangeText={(text) => {
            setKcal(text);
            setSuggested(false);
          }}
          placeholder="Optional"
          keyboardType="number-pad"
          error={errors.kcal}
          outlineError
        />
        <TextField
          label="Daily protein (g)"
          value={protein}
          onChangeText={(text) => {
            setProtein(text);
            setSuggested(false);
          }}
          placeholder="Optional"
          keyboardType="number-pad"
          error={errors.protein}
          outlineError
        />
        {weight === null ? (
          <LinkButton title="Add your bodyweight to get a suggestion" onPress={() => router.push(href('/body-stats'))} />
        ) : (
          <>
            <Button title="Suggest from my weight" variant="ghost" disabled={weight === undefined} onPress={suggest} />
            <Text variant="footnote" tone="muted">
              {SUGGESTION_NOTE}
            </Text>
          </>
        )}
        {suggested ? (
          <Text variant="footnote" tone="muted">
            Suggested, not saved yet.
          </Text>
        ) : null}
      </Card>

      {errors.form ? (
        <Text variant="footnote" tone="danger">
          {errors.form}
        </Text>
      ) : null}
      <Button title="Save" onPress={save} />

      <View style={styles.section}>
        <SectionHeader title="Photo estimates" />
        <Card>
          <Text variant="headline">{NOTICE_TITLE}</Text>
          <Text variant="footnote" tone="muted">
            {NOTICE}
          </Text>
          {settings.photoConsentAt ? (
            <LinkButton title="Withdraw consent" tone="danger" onPress={() => setPhotoConsent(false)} />
          ) : (
            <Text variant="footnote">You have not agreed. You are asked before your next estimate.</Text>
          )}
        </Card>
      </View>
    </Screen>
  );
}

const useStyles = createStyles(() => ({
  section: { gap: theme.spacing.sm },
}));
