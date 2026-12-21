import { useState } from 'react';
import { TextInput, StyleSheet } from 'react-native';
import { useAuth } from '@/core/auth/AuthProvider';
import { validateCredentials } from '@/core/auth/validate';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { theme } from '@/ui/theme';

export default function SignIn() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'signIn' | 'signUp'>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const problem = validateCredentials(email, password);
    if (problem) return setMessage(problem);
    setBusy(true);
    setMessage(null);
    try {
      const result = mode === 'signIn' ? await signIn(email.trim(), password) : await signUp(email.trim(), password);
      if (!result.ok) setMessage(result.message);
      else if (result.needsConfirmation) setMessage('Check your email to confirm your account, then sign in.');
    } catch {
      setMessage('Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Text variant="title">VSTREAK</Text>
      <Card>
        <TextInput
          style={styles.input}
          placeholder="Email"
          placeholderTextColor={theme.colors.textMuted}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        <TextInput
          style={styles.input}
          placeholder="Password"
          placeholderTextColor={theme.colors.textMuted}
          secureTextEntry
          autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
          value={password}
          onChangeText={setPassword}
        />
        {message ? <Text variant="caption" tone="danger">{message}</Text> : null}
        <Button title={mode === 'signIn' ? 'Sign in' : 'Create account'} onPress={submit} loading={busy} />
        <Button
          title={mode === 'signIn' ? 'Need an account? Sign up' : 'Have an account? Sign in'}
          variant="ghost"
          onPress={() => {
            setMode(mode === 'signIn' ? 'signUp' : 'signIn');
            setMessage(null);
          }}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 48,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: theme.spacing.md,
    color: theme.colors.text,
    backgroundColor: theme.colors.surface,
  },
});
