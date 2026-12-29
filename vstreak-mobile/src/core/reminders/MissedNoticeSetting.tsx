import { View } from 'react-native';
import { setMissedNotice, useMissedNotice } from '@/core/reminders/missedNotice';
import { NotificationsOff } from '@/core/reminders/NotificationsOff';
import { useReminderPermission } from '@/core/reminders/useReminderPermission';
import { List } from '@/ui/List';
import { SwitchRow } from '@/ui/SwitchRow';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

export function MissedNoticeSetting() {
  const styles = useStyles();
  const on = useMissedNotice();
  const { permission, ask } = useReminderPermission();
  if (on === undefined) return null;

  const change = (next: boolean) => {
    setMissedNotice(next);
    if (next) void ask();
  };

  return (
    <View style={styles.group}>
      <List>
        <SwitchRow title="Missed task notice" value={on} onChange={change} />
      </List>
      <Text variant="footnote" tone="muted">
        A notification at 9:00 am after a day with tasks left undone.
      </Text>
      {on ? (
        <NotificationsOff
          permission={permission}
          ask={ask}
          text="Notifications are off for VSTREAK, so this notice will not arrive."
        />
      ) : null}
    </View>
  );
}

const useStyles = createStyles(() => ({ group: { gap: theme.spacing.sm } }));
