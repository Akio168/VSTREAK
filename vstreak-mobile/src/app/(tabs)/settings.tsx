import { useState } from 'react';
import { Alert, Linking } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@/core/auth/AuthProvider';
import { deleteAccount } from '@/core/auth/deleteAccount';
import { href } from '@/core/href';
import { SyncIndicator } from '@/core/offline/SyncIndicator';
import { registry } from '@/modules';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { List, ListRow } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { SectionHeader } from '@/ui/SectionHeader';
import { Text } from '@/ui/Text';

export default function Settings() {
  const router = useRouter();
  const { session, signOut } = useAuth();
  const [deleting, setDeleting] = useState(false);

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
      <Text variant="largeTitle" accessibilityRole="header">
        Settings
      </Text>
      <Card>
        <Text variant="label">Signed in as</Text>
        <Text tone="muted">{session?.user.email}</Text>
        <SyncIndicator />
      </Card>
      <List>
        <ListRow title="Body stats" onPress={() => router.push(href('/body-stats'))} />
      </List>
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
