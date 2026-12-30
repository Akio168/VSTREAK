import { View } from 'react-native';
import { setCalendarSwitch, useCalendarSwitch } from '@/core/calendar/calendarSwitch';
import { phoneCalendar } from '@/core/calendar/phoneCalendar';
import { PermissionOff } from '@/core/PermissionOff';
import { usePermission } from '@/core/usePermission';
import { List } from '@/ui/List';
import { SwitchRow } from '@/ui/SwitchRow';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

/** Nothing where the phone's calendar cannot be reached, as in Expo Go. */
export function PhoneCalendarSetting() {
  const styles = useStyles();
  const on = useCalendarSwitch();
  const { permission, ask } = usePermission(phoneCalendar);
  if (!phoneCalendar.available || on === undefined) return null;

  const change = (next: boolean) => {
    setCalendarSwitch(next);
    if (next) void ask();
  };

  return (
    <View style={styles.group}>
      <List>
        <SwitchRow title="Show tasks in phone calendar" value={on} onChange={change} />
      </List>
      <Text variant="footnote" tone="muted">
        Adds a calendar named VSTREAK. Turning this off removes it.
      </Text>
      {on ? (
        <PermissionOff
          permission={permission}
          ask={ask}
          text="Calendar access is off for VSTREAK, so your tasks are not updated there."
          allowTitle="Allow calendar access"
        />
      ) : null}
    </View>
  );
}

const useStyles = createStyles(() => ({ group: { gap: theme.spacing.sm } }));
