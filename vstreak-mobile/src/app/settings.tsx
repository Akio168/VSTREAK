import { useState } from 'react';
import { Alert, Linking } from 'react-native';
import { useRouter } from 'expo-router';
import { setAppearance, useAppearance, type AppearanceChoice } from '@/core/appearance';
import { AssistantSettings } from '@/core/assistant/AssistantSettings';
import { useAuth } from '@/core/auth/AuthProvider';
import { deleteAccount } from '@/core/auth/deleteAccount';
import { PhoneCalendarSetting } from '@/core/calendar/PhoneCalendarSetting';
import { href } from '@/core/href';
import { useCurrency } from '@/core/money/useCurrency';
import { SyncIndicator } from '@/core/offline/SyncIndicator';
import { MissedNoticeSetting } from '@/core/reminders/MissedNoticeSetting';
import { registry } from '@/modules';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { List, ListRow } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { SectionHeader } from '@/ui/SectionHeader';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { Text } from '@/ui/Text';

const APPEARANCES: readonly { value: AppearanceChoice; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const assistantModules = registry.assistants().map(({ id }) => ({
  id,
  title: registry.tabs().find((m) => m.id === id)?.title ?? id,
}));

export default function Settings() {
  const router = useRouter();
  const { session, signOut } = useAuth();
  const [deleting, setDeleting] = useState(false);
  const appearance = useAppearance();
  const currency = useCurrency();

  function confirmDelete() {
    if (deleting) return;
    Alert.alert('Delete account', 'This permanently deletes your account and all your data.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (deleting) return;
          setDeleting(true);
          const result = await deleteAccount();
          setDeleting(false);
          if (!result.ok) Alert.alert('Error', result.message);
        },
      },
    ]);
  }

  return (
    <Screen>
      <Card>
        <Text variant="label">Signed in as</Text>
        <Text tone="muted">{session?.user.email}</Text>
        <SyncIndicator />
      </Card>
      <List>
        <ListRow title="Body stats" onPress={() => router.push(href('/body-stats'))} />
        <ListRow title="Currency" value={currency} onPress={() => router.push(href('/currency'))} />
      </List>
      <MissedNoticeSetting />
      <PhoneCalendarSetting />
      <AssistantSettings modules={assistantModules} />
      <SectionHeader title="Appearance" />
      <SegmentedControl label="Appearance" options={APPEARANCES} value={appearance} onChange={setAppearance} />
      <Button title="Sign out" variant="ghost" onPress={() => void signOut()} />
      <Button title="Delete account" variant="danger" onPress={confirmDelete} loading={deleting} />
      <SectionHeader title="Credits" />
      <List>
        {registry.credits().map((c) => (
          <ListRow key={c.url} title={c.text} onPress={() => Linking.openURL(c.url).catch(() => undefined)} />
        ))}
      </List>
    </Screen>
  );
}
