import { Linking, View } from 'react-native';
import type { PermissionState } from '@/core/usePermission';
import { LinkButton } from '@/ui/LinkButton';
import { Text } from '@/ui/Text';

type Props = PermissionState & { text: string; allowTitle: string };

/** Says what does not work without the permission, with the way to change that. Nothing while it is given or not known. */
export function PermissionOff({ permission, ask, text, allowTitle }: Props) {
  if (permission === undefined || permission === 'granted') return null;
  return (
    <View>
      <Text variant="footnote" tone="muted" accessibilityLiveRegion="polite">
        {text}
      </Text>
      {permission === 'askable' ? (
        // On a phone that was never asked, its settings may not list the permission yet.
        <LinkButton title={allowTitle} onPress={() => void ask()} />
      ) : (
        <LinkButton title="Open Settings" onPress={() => void Linking.openSettings().catch(() => undefined)} />
      )}
    </View>
  );
}
