import { Pressable, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { StatCard } from '@/modules/gym/components/StatCard';
import { useWeekNumbers } from '@/modules/gym/hooks/useWeekSummary';
import { href } from '@/modules/gym/href';
import { LoadingCard } from '@/modules/gym/widgets/LoadingCard';
import { Card } from '@/ui/Card';
import { grouped } from '@/ui/format';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

// From this text size the two cards sit under each other.
const STACK_FONT_SCALE = 1.3;

/** This week's calories and working sets. */
export function NumbersWidget() {
  const styles = useStyles();
  const router = useRouter();
  const { fontScale } = useWindowDimensions();
  const numbers = useWeekNumbers();
  if (!numbers) return <LoadingCard />;
  const stacked = fontScale > STACK_FONT_SCALE;

  return (
    <View style={[styles.row, stacked && styles.stacked]}>
      <View style={!stacked && styles.column}>
        {numbers.missing === 'all' ? (
          <Card style={styles.fill}>
            <Text variant="footnote" tone="muted">
              Burned this week
            </Text>
            <Pressable
              accessibilityRole="link"
              onPress={() => router.push(href('/body-stats'))}
              style={({ pressed }) => [styles.link, pressed && styles.pressed]}
            >
              <Text tone="accent">Add your bodyweight</Text>
            </Pressable>
          </Card>
        ) : (
          <StatCard
            label="Burned this week"
            value={`${grouped(Math.round(numbers.kcal))} kcal`}
            note={numbers.missing === 'some' ? 'Some workouts are not counted' : 'approximate'}
          />
        )}
      </View>
      <View style={!stacked && styles.column}>
        <StatCard label="Working sets" value={String(numbers.workingSets)} note="this week" />
      </View>
    </View>
  );
}

const useStyles = createStyles(() => ({
  row: { flexDirection: 'row', gap: theme.spacing.md },
  stacked: { flexDirection: 'column' },
  column: { flex: 1 },
  fill: { flexGrow: 1 },
  link: { minHeight: 44, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
}));
