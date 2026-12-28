import { Pressable, View } from 'react-native';
import { CURRENCIES } from '@/core/money/currencies';
import { useCurrency } from '@/core/money/useCurrency';
import { useProfile } from '@/core/profile/profile';
import { useUpdateProfile } from '@/core/profile/useUpdateProfile';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon, icons } from '@/ui/Icon';
import { List } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';

/** The currency new amounts are entered in. */
export function CurrencyScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const profile = useProfile();
  const chosen = useCurrency();
  const update = useUpdateProfile();

  // No tick before the profile has loaded: it would be a guess.
  if (!profile.data) {
    const failed = profile.isError || profile.fetchStatus === 'paused';
    return (
      <Screen>
        {failed ? (
          <Card>
            <Text tone="muted">Couldn’t load your currency. Check your connection.</Text>
            <Button title="Try again" variant="ghost" onPress={() => void profile.refetch()} />
          </Card>
        ) : (
          <Text tone="muted">Loading…</Text>
        )}
      </Screen>
    );
  }

  return (
    <Screen>
      <View accessibilityRole="radiogroup" accessibilityLabel="Currency">
        <List>
          {CURRENCIES.map(({ code, name }) => {
            const selected = code === chosen;
            return (
              <Pressable
                key={code}
                accessibilityRole="radio"
                accessibilityLabel={`${name}, ${code}`}
                accessibilityState={{ checked: selected }}
                onPress={() => {
                  if (!selected) update({ currency: code });
                }}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <View style={styles.titles}>
                  <Text>{name}</Text>
                  <Text variant="footnote" tone="muted">
                    {code}
                  </Text>
                </View>
                {selected ? <Icon icon={icons.check} color={colors.tint} /> : null}
              </Pressable>
            );
          })}
        </List>
      </View>
      <Text variant="footnote" tone="muted" style={styles.note}>
        New entries use this currency. Old entries keep theirs and are not converted.
      </Text>
    </Screen>
  );
}

const useStyles = createStyles(({ colors }) => ({
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
  },
  titles: { flex: 1 },
  pressed: { backgroundColor: colors.fill },
  note: { paddingHorizontal: theme.spacing.xs },
}));
