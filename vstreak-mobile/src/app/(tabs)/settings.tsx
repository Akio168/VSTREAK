import { useState } from 'react';
import { Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@/core/auth/AuthProvider';
import { deleteAccount } from '@/core/auth/deleteAccount';
import { href } from '@/core/href';
import { SyncIndicator } from '@/core/offline/SyncIndicator';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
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
      <Text variant="title">Settings</Text>
      <Card>
        <Text variant="label">Signed in as</Text>
        <Text tone="muted">{session?.user.email}</Text>
        <SyncIndicator />
      </Card>
      <Button title="Body stats" variant="ghost" onPress={() => router.push(href('/body-stats'))} />
      <Button title="Sign out" variant="ghost" onPress={() => void signOut()} />
      <Button title="Delete account" variant="danger" onPress={confirmDelete} loading={deleting} />
    </Screen>
  );
}
