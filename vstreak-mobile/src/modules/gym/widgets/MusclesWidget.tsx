import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useMuscleWeek } from '@/modules/gym/hooks/useMuscleWeek';
import type { MuscleIntensity } from '@/modules/gym/muscles';
import { setCount } from '@/modules/gym/widgets/dayText';
import { LoadingCard } from '@/modules/gym/widgets/LoadingCard';
import { BodyMap } from '@/ui/body/BodyMap';
import { muscleGroupLabel, type MuscleGroup } from '@/ui/bodyGroups';
import { Card } from '@/ui/Card';
import { HeatLegend } from '@/ui/HeatLegend';
import { SectionHeader } from '@/ui/SectionHeader';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';

const TITLE = 'Muscles this week';

const nameAndSets = (m: MuscleIntensity) => `${muscleGroupLabel(m.group)}, ${setCount(m.sets)}`;

/** "Chest worked hardest · calves not yet". Undefined when no set could be assigned to a muscle. */
function headline(list: readonly MuscleIntensity[]): string | undefined {
  if (list[0].sets === 0) return undefined;
  const hardest = `${muscleGroupLabel(list[0].group)} worked hardest`;
  const untrained = list.filter((m) => m.sets === 0).map((m) => muscleGroupLabel(m.group).toLowerCase());
  if (untrained.length === 0) return hardest;
  // Early in the week most groups are untrained; naming them all would bury the point.
  const rest = untrained.length > 2 ? `${untrained.length} muscles` : untrained.join(' and ');
  return `${hardest} · ${rest} not yet`;
}

function bodySummary(list: readonly MuscleIntensity[], selected: MuscleIntensity | undefined): string {
  const top = list.filter((m) => m.sets > 0).slice(0, 3);
  return [
    'Muscle map of this week, front and back.',
    top.length > 0 ? `Hardest: ${top.map(nameAndSets).join('; ')}.` : 'No muscles trained yet.',
    selected ? `Selected: ${nameAndSets(selected)}.` : null,
  ]
    .filter(Boolean)
    .join(' ');
}

/** This week's intensity on the body, with the numbers for every muscle group below. */
export function MusclesWidget() {
  const styles = useStyles();
  const { colors } = useTheme();
  const week = useMuscleWeek();
  const [selected, setSelected] = useState<MuscleGroup | null>(null);
  const [details, setDetails] = useState(false);
  const toggle = (group: MuscleGroup) => setSelected((current) => (current === group ? null : group));

  if (!week) {
    return (
      <View style={styles.section}>
        <SectionHeader title={TITLE} />
        <LoadingCard />
      </View>
    );
  }
  const { list, levels, trained } = week;
  const picked = list.find((m) => m.group === selected);
  const hardest = list[0].sets;

  return (
    <View style={styles.section}>
      <SectionHeader
        title={TITLE}
        action={{
          label: details ? 'Hide details' : 'Details',
          accessibilityLabel: details ? 'Hide intensity by muscle' : 'Show intensity by muscle',
          onPress: () => setDetails((v) => !v),
        }}
      />
      {/* Over the map, which is tall enough to hide a list under it. */}
      {details ? (
        <Card>
          <Text variant="label">{trained ? headline(list) : 'No sets yet this week'}</Text>
          <View>
            {list.map((m) => (
              <Pressable
                key={m.group}
                accessibilityRole="button"
                accessibilityLabel={nameAndSets(m)}
                accessibilityState={{ selected: m.group === selected }}
                onPress={() => toggle(m.group)}
                style={({ pressed }) => [styles.muscle, (m.group === selected || pressed) && styles.highlight]}
              >
                <View style={styles.line}>
                  <Text variant="label" style={styles.name}>
                    {muscleGroupLabel(m.group)}
                  </Text>
                  <Text variant="footnote" tone="muted">
                    {setCount(m.sets)}
                  </Text>
                </View>
                <View style={styles.track}>
                  <View
                    testID={`bar-${m.group}`}
                    style={[styles.bar, { width: `${hardest > 0 ? (m.sets / hardest) * 100 : 0}%`, backgroundColor: colors.heat[m.level] }]}
                  />
                </View>
              </Pressable>
            ))}
          </View>
          <Text variant="footnote" tone="muted">
            Counted in working sets. Helper muscles count for part of a set.
          </Text>
        </Card>
      ) : null}
      <Card>
        <BodyMap levels={levels} selected={selected} onSelect={toggle} summary={bodySummary(list, picked)} />
        <HeatLegend />
        <Text
          accessibilityLiveRegion="polite"
          variant={picked ? 'label' : 'footnote'}
          tone={picked ? 'default' : 'muted'}
          style={styles.centred}
        >
          {picked ? `${muscleGroupLabel(picked.group)} · ${setCount(picked.sets)} this week` : 'Tap a muscle to see its sets.'}
        </Text>
      </Card>
    </View>
  );
}

const useStyles = createStyles(({ colors }) => ({
  section: { gap: theme.spacing.sm },
  centred: { textAlign: 'center' },
  // The highlight reaches past the text, which stays in line with the card's heading.
  muscle: {
    minHeight: 44,
    justifyContent: 'center',
    gap: 6,
    marginHorizontal: -theme.spacing.sm,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 6,
    borderRadius: theme.radius.sm,
  },
  highlight: { backgroundColor: colors.fill },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: theme.spacing.sm },
  name: { flex: 1 },
  // A hairline edge keeps the track visible on the highlighted row, which has the same fill.
  track: { height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: colors.fill, borderWidth: 0.5, borderColor: colors.separator },
  bar: { height: '100%', borderRadius: 3 },
}));
