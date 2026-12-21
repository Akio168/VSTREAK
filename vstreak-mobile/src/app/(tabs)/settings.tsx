import { Alert } from 'react-native';
import { useAuth } from '@/core/auth/AuthProvider';
import { deleteAccount } from '@/core/auth/deleteAccount';
import { SyncIndicator } from '@/core/offline/SyncIndicator';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

export default function Settings() {
  const { session, signOut } = useAuth();

  function confirmDelete() {
    Alert.alert('Delete account', 'This permanently deletes your account and all your data.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const result = await deleteAccount();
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
      <Button title="Sign out" variant="ghost" onPress={() => void signOut()} />
      <Button title="Delete account" variant="danger" onPress={confirmDelete} />
    </Screen>
  );
}
