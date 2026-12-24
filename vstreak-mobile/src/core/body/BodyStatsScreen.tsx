import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { bodyweightSeries } from '@/core/body/series';
import { useBodyMeasurements } from '@/core/body/useBodyMeasurements';
import { useBodyweightActions } from '@/core/body/useBodyweightActions';
import { validateBodyweightKg, validateDateOfBirth, validateHeightCm } from '@/core/body/validation';
import { localDateString, resolveTimeZone } from '@/core/dates';
import { useProfile, type Profile } from '@/core/profile/profile';
import { useUpdateProfile } from '@/core/profile/useUpdateProfile';
import { formatWeight, parseWeightInput, type WeightUnit } from '@/core/units';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { describeTrend } from '@/ui/charts/describe';
import { LineChart } from '@/ui/charts/LineChart';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { theme } from '@/ui/theme';

const GENDERS: { value: NonNullable<Profile['gender']>; label: string }[] = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
];
const UNITS: WeightUnit[] = ['kg', 'lb'];

export function BodyStatsScreen() {
  const { data: profile } = useProfile();
  const { data: measurements } = useBodyMeasurements();
  const { addBodyweight, deleteBodyweight } = useBodyweightActions();
  const updateProfile = useUpdateProfile();
  const unit = profile?.weight_unit ?? 'kg';
  const today = localDateString(new Date(), resolveTimeZone(profile?.timezone));

  const [height, setHeight] = useState('');
  const [dob, setDob] = useState('');
  const [weight, setWeight] = useState('');
  const [errors, setErrors] = useState<{ height?: string; dob?: string; weight?: string }>({});
  const touched = useRef({ height: false, dob: false });
  const initialised = useRef(false);

  // Prefill once when the profile arrives, never over text the user has already typed.
  useEffect(() => {
    if (initialised.current || !profile) return;
    initialised.current = true;
    if (!touched.current.height) setHeight(profile.height_cm === null ? '' : String(profile.height_cm));
    if (!touched.current.dob) setDob(profile.date_of_birth ?? '');
  }, [profile]);

  const entries = useMemo(
    () => [...(measurements ?? [])].sort((a, b) => Date.parse(b.measuredAt) - Date.parse(a.measuredAt)),
    [measurements],
  );
  const series = useMemo(() => bodyweightSeries(measurements ?? [], today), [measurements, today]);
  const chartValue = (kg: number) => formatWeight(kg, unit);

  function saveHeight() {
    const trimmed = height.trim();
    const cm = /^\d+(\.\d+)?$/.test(trimmed) ? Number(trimmed) : null;
    const problem = validateHeightCm(cm);
    setErrors((e) => ({ ...e, height: problem ?? undefined }));
    if (!problem) updateProfile({ height_cm: cm });
  }

  function saveDob() {
    const problem = validateDateOfBirth(dob, today);
    setErrors((e) => ({ ...e, dob: problem ?? undefined }));
    if (!problem) updateProfile({ date_of_birth: dob.trim() });
  }

  function addEntry() {
    const kg = parseWeightInput(weight, unit);
    if (kg === null) {
      setErrors((e) => ({ ...e, weight: 'Enter a valid weight.' }));
      return;
    }
    const problem = validateBodyweightKg(kg);
    if (problem) {
      setErrors((e) => ({ ...e, weight: problem }));
      return;
    }
    const outcome = addBodyweight(kg);
    if (!outcome.ok) {
      setErrors((e) => ({ ...e, weight: outcome.message }));
      return;
    }
    setErrors((e) => ({ ...e, weight: undefined }));
    setWeight('');
  }

  return (
    <Screen>
      <Card>
        <Text variant="label">Height</Text>
        <TextField
          label="Height (cm)"
          value={height}
          onChangeText={(text) => {
            touched.current.height = true;
            setHeight(text);
          }}
          keyboardType="decimal-pad"
          error={errors.height}
        />
        <Button title="Save height" onPress={saveHeight} />
      </Card>

      <Card>
        <Text variant="label">Date of birth</Text>
        <TextField
          value={dob}
          onChangeText={(text) => {
            touched.current.dob = true;
            setDob(text);
          }}
          placeholder="YYYY-MM-DD"
          accessibilityLabel="Date of birth"
          error={errors.dob}
        />
        <Button title="Save date of birth" onPress={saveDob} />
      </Card>

      <Card>
        <Text variant="label">Gender</Text>
        <View style={styles.row}>
          {GENDERS.map((g) => (
            <Button
              key={g.value}
              title={g.label}
              variant={profile?.gender === g.value ? 'primary' : 'ghost'}
              onPress={() => updateProfile({ gender: g.value })}
            />
          ))}
        </View>
      </Card>

      <Card>
        <Text variant="label">Weight unit</Text>
        <View style={styles.row}>
          {UNITS.map((u) => (
            <Button key={u} title={u} variant={unit === u ? 'primary' : 'ghost'} onPress={() => updateProfile({ weight_unit: u })} />
          ))}
        </View>
      </Card>

      <Card>
        <Text variant="label">Bodyweight</Text>
        <TextField
          label={`Weight (${unit})`}
          value={weight}
          onChangeText={setWeight}
          keyboardType="decimal-pad"
          error={errors.weight}
        />
        <Button title="Add entry" onPress={addEntry} />
        {measurements === undefined ? null : (
          <LineChart
            points={series}
            format={chartValue}
            summary={describeTrend('Bodyweight', series, chartValue)}
            emptyText="Add a few more entries to see a trend"
          />
        )}
        {measurements === undefined ? null : entries.length === 0 ? (
          <Text tone="muted">No entries yet.</Text>
        ) : (
          entries.map((m) => {
            const label = `${formatWeight(m.weightKg, unit)} · ${m.localDate}`;
            return (
              <View key={m.id} style={styles.entryRow}>
                <Text testID="bodyweight-entry" tone="muted" style={styles.entryText}>
                  {label}
                </Text>
                <Button
                  title="Delete"
                  variant="danger"
                  onPress={() =>
                    Alert.alert('Delete entry?', label, [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Delete', style: 'destructive', onPress: () => deleteBodyweight(m) },
                    ])
                  }
                />
              </View>
            );
          })
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: theme.spacing.sm },
  entryRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  entryText: { flex: 1 },
});
