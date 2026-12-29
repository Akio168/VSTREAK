import { Linking, View } from 'react-native';
import type { useReminderPermission } from '@/core/reminders/useReminderPermission';
import { LinkButton } from '@/ui/LinkButton';
import { Text } from '@/ui/Text';

type Props = ReturnType<typeof useReminderPermission> & { text: string };

/** Says that a reminder will not arrive, with the way to change that. Nothing while they are allowed or not known. */
export function NotificationsOff({ permission, ask, text }: Props) {
  if (permission === undefined || permission === 'granted') return null;
  return (
    <View>
      <Text variant="footnote" tone="muted" accessibilityLiveRegion="polite">
        {text}
      </Text>
      {permission === 'askable' ? (
        // On a phone that was never asked, its settings may not list the app's notifications yet.
        <LinkButton title="Allow notifications" onPress={() => void ask()} />
      ) : (
        <LinkButton title="Open Settings" onPress={() => void Linking.openSettings().catch(() => undefined)} />
      )}
    </View>
  );
}
