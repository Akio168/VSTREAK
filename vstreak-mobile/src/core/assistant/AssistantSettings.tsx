import { View } from 'react-native';
import { useSession } from '@/core/assistant/AssistantProvider';
import { setModuleOn, useOffModules } from '@/core/assistant/preferences';
import { useAuth } from '@/core/auth/AuthProvider';
import { List } from '@/ui/List';
import { SectionHeader } from '@/ui/SectionHeader';
import { SwitchRow } from '@/ui/SwitchRow';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

/** What the assistant may use. `modules` come from the route, since core knows no module. */
export function AssistantSettings({ modules }: { modules: readonly { id: string; title: string }[] }) {
  const styles = useStyles();
  const userId = useAuth().session?.user.id;
  const { turn } = useSession();
  const off = useOffModules(userId);
  if (!userId || !off) return null;

  return (
    <View style={styles.group}>
      <SectionHeader title="Assistant" />
      <List>
        {modules.map(({ id, title }) => (
          <SwitchRow
            key={id}
            title={title}
            value={!off.includes(id)}
            onChange={(on) => {
              setModuleOn(userId, id, on);
              // So that what was read from it is not sent again.
              turn.reset();
            }}
          />
        ))}
      </List>
      <Text variant="footnote" tone="muted">
        What the assistant can read and change. Changing either one clears the chat.
      </Text>
    </View>
  );
}

const useStyles = createStyles(() => ({ group: { gap: theme.spacing.sm } }));
