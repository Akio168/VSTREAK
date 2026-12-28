import DateTimePicker from '@expo/ui/community/datetime-picker';
import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { dayLabel, fullDate } from '@/core/dates';
import { Chevron } from '@/ui/List';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';

// The pickers work with instants; noon keeps the day the same however they round it.
const toDate = (localDate: string, hour = 12) => {
  const [y, m, d] = localDate.split('-').map(Number);
  return new Date(y, m - 1, d, hour);
};
const two = (n: number) => String(n).padStart(2, '0');
const toLocalDate = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;

type Props = { value: string; first: string; today: string; onChange: (localDate: string) => void };

/** The date of an entry, limited to the days that are loaded. iOS has the picker in the row, Android a dialog. */
export function DateRow({ value, first, today, onChange }: Props) {
  const styles = useStyles();
  const { scheme } = useTheme();
  const [open, setOpen] = useState(false);
  const shared = {
    value: toDate(value),
    mode: 'date',
    minimumDate: toDate(first, 0),
    maximumDate: toDate(today, 23),
  } as const;
  const shown = value === today || dayLabel(value, today) === 'Yesterday' ? dayLabel(value, today) : fullDate(value);

  if (Platform.OS === 'ios') {
    return (
      <View style={styles.row}>
        <Text style={styles.label}>Date</Text>
        <DateTimePicker
          {...shared}
          display="compact"
          themeVariant={scheme}
          onValueChange={(_, date) => onChange(toLocalDate(date))}
        />
      </View>
    );
  }
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Date, ${shown}`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <Text style={styles.label}>Date</Text>
        <Text tone="muted">{shown}</Text>
        <Chevron />
      </Pressable>
      {open ? (
        <DateTimePicker
          {...shared}
          presentation="dialog"
          onValueChange={(_, date) => {
            setOpen(false);
            onChange(toLocalDate(date));
          }}
          onDismiss={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

const useStyles = createStyles(({ colors }) => ({
  row: {
    minHeight: 48,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
  },
  label: { flexGrow: 1, flexShrink: 1 },
  pressed: { backgroundColor: colors.fill },
}));
