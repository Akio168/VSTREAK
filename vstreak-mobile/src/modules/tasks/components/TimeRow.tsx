import DateTimePicker from '@expo/ui/community/datetime-picker';
import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { timeText } from '@/modules/tasks/components/format';
import { LinkButton } from '@/ui/LinkButton';
import { Chevron } from '@/ui/List';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';

type Props = { value: number | null; onChange: (minutes: number | null) => void };

const FIRST_TIME = 9 * 60;

const toDate = (minutes: number) => new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60);
const toMinutes = (date: Date) => date.getHours() * 60 + date.getMinutes();

/** An optional time of day. iOS has the picker in the row, Android a dialog. */
export function TimeRow({ value, onChange }: Props) {
  const styles = useStyles();
  const { scheme } = useTheme();
  const [open, setOpen] = useState(false);
  const inRow = Platform.OS === 'ios' && value !== null;
  const shown = value === null ? 'None' : timeText(value);
  const press = () => (Platform.OS === 'ios' ? onChange(FIRST_TIME) : setOpen(true));
  const remove = value === null ? null : <LinkButton title="Remove" accessibilityLabel="Remove time" onPress={() => onChange(null)} />;

  return (
    <View>
      {inRow ? (
        <View style={styles.row}>
          <Text style={styles.label}>Time</Text>
          <DateTimePicker
            value={toDate(value)}
            mode="time"
            display="compact"
            themeVariant={scheme}
            onValueChange={(_, date) => onChange(toMinutes(date))}
          />
          {remove}
        </View>
      ) : (
        <View style={styles.split}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Time, ${shown}`}
            onPress={press}
            style={({ pressed }) => [styles.row, styles.grow, pressed && styles.pressed]}
          >
            <Text style={styles.label}>Time</Text>
            <Text tone="muted">{shown}</Text>
            <Chevron />
          </Pressable>
          {remove ? <View style={styles.after}>{remove}</View> : null}
        </View>
      )}
      {open ? (
        <DateTimePicker
          value={toDate(value ?? FIRST_TIME)}
          mode="time"
          presentation="dialog"
          onValueChange={(_, date) => {
            setOpen(false);
            onChange(toMinutes(date));
          }}
          onDismiss={() => setOpen(false)}
        />
      ) : null}
    </View>
  );
}

const useStyles = createStyles(({ colors }) => ({
  split: { flexDirection: 'row', alignItems: 'center' },
  row: {
    minHeight: 48,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignContent: 'center',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
  },
  grow: { flex: 1 },
  label: { flexGrow: 1, flexShrink: 1 },
  after: { paddingRight: theme.spacing.md },
  pressed: { backgroundColor: colors.fill },
}));
