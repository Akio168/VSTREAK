import { useRouter } from 'expo-router';
import { useBodyMeasurements } from '@/core/body/useBodyMeasurements';
import { localDateString, resolveTimeZone } from '@/core/dates';
import { useProfile } from '@/core/profile/profile';
import { weeklyCalories, weeklyVolume } from '@/modules/gym/charts';
import { useGymHistory } from '@/modules/gym/hooks/useGymHistory';
import { useGymSessions } from '@/modules/gym/hooks/useGymSessions';
import { href } from '@/modules/gym/href';
import { formatWeight } from '@/modules/gym/units';
import { BarChart } from '@/ui/charts/BarChart';
import { describeBars } from '@/ui/charts/describe';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { grouped } from '@/ui/format';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

export function Progress() {
  const router = useRouter();
  const { data: history } = useGymHistory();
  const { data: sessions } = useGymSessions();
  const { data: measurements } = useBodyMeasurements();
  const { data: profile } = useProfile();
  const unit = profile?.weight_unit ?? 'kg';
  const now = new Date();
  const today = localDateString(now, resolveTimeZone(profile?.timezone));

  const volume = history === undefined ? null : weeklyVolume(history, today);
  const calories =
    history === undefined || sessions === undefined || measurements === undefined
      ? null
      : weeklyCalories(sessions, history, measurements, today, now);
  const weight = (kg: number) => formatWeight(kg, unit);
  const kcal = (v: number) => `${grouped(Math.round(v))} kcal`;

  return (
    <Screen>
      <Card>
        <Text variant="label">Weekly volume</Text>
        {volume === null ? (
          <Text tone="muted">Loading…</Text>
        ) : (
          <BarChart
            points={volume}
            format={weight}
            summary={describeBars('Weekly volume', volume, weight)}
            emptyText="No weighted sets in the last 12 weeks."
          />
        )}
      </Card>

      <Card>
        <Text variant="label">Weekly calories (approximate)</Text>
        {calories === null ? (
          <Text tone="muted">Loading…</Text>
        ) : (
          <>
            {/* With every week unknown, "No calories" would be false: show only the note below. */}
            {calories.missingBodyweight && calories.points.every((p) => p.value === 0) ? null : (
              <BarChart
                points={calories.points}
                format={kcal}
                summary={describeBars('Weekly calories', calories.points, kcal)}
                emptyText="No calories in the last 12 weeks."
              />
            )}
            {calories.missingBodyweight ? (
              <>
                <Text tone="muted">
                  {measurements?.length
                    ? 'Some workouts have no bodyweight on or before their date, so their calories are not counted.'
                    : 'Add your bodyweight to see calories.'}
                </Text>
                <Button title="Body stats" variant="ghost" onPress={() => router.push(href('/body-stats'))} />
              </>
            ) : null}
          </>
        )}
      </Card>
    </Screen>
  );
}
