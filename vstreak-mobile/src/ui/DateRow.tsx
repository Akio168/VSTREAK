import DateTimePicker from '@expo/ui/community/datetime-picker';
import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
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

type Props = {
  label: string;
  value: string;
  /** How the day reads on Android, where the row shows it itself. */
  shown: string;
  /** The first and last day that can be picked. */
  min?: string;
  max?: string;
  onChange: (localDate: string) => void;
};

/** A day in a list. iOS has the picker in the row, Android a dialog. */
export function DateRow({ label, value, shown, min, max, onChange }: Props) {
  const styles = useStyles();
  const { scheme } = useTheme();
  const [open, setOpen] = useState(false);
  const shared = {
    value: toDate(value),
    mode: 'date',
    minimumDate: min === undefined ? undefined : toDate(min, 0),
    maximumDate: max === undefined ? undefined : toDate(max, 23),
  } as const;

  if (Platform.OS === 'ios') {
    return (
      <View style={styles.row}>
        <Text style={styles.label}>{label}</Text>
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
        accessibilityLabel={`${label}, ${shown}`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <Text style={styles.label}>{label}</Text>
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
    alignContent: 'center',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
  },
  label: { flexGrow: 1, flexShrink: 1 },
  pressed: { backgroundColor: colors.fill },
}));
