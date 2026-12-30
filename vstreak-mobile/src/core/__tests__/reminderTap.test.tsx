import { act, screen } from '@testing-library/react-native';
import { Stack, Tabs, useLocalSearchParams, useRouter } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { href } from '@/core/href';

// The routes a tap can meet, with the way `(tabs)/_layout.tsx` opens a path.
let tap: (path: string) => void;
let mounted: number;

function TabsLayout() {
  const router = useRouter();
  useEffect(() => {
    mounted++;
    return () => void mounted--;
  }, []);
  useEffect(() => {
    tap = (path) => router.dismissTo(href(path));
  }, [router]);
  return (
    <Tabs>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="tasks" />
    </Tabs>
  );
}
function Day() {
  return <Text>{`day ${useLocalSearchParams<{ day?: string }>().day}`}</Text>;
}
const routes = {
  _layout: () => <Stack />,
  settings: () => null,
  '(tabs)/_layout': TabsLayout,
  '(tabs)/index': () => null,
  '(tabs)/tasks/_layout': { unstable_settings: { anchor: 'index' }, default: () => <Stack /> },
  '(tabs)/tasks/index': Day,
  '(tabs)/tasks/add': () => null,
};

beforeEach(() => (mounted = 0));

test.each(['/', '/tasks', '/tasks?day=2026-12-29', '/tasks/add', '/settings'])('from %s, a tap shows its day in the one set of tabs', async (from) => {
  await renderRouter(routes, { initialUrl: '/' });
  if (from !== '/') await act(async () => require('expo-router').router.push(from));
  await act(async () => tap('/tasks?day=2026-12-31'));
  expect(screen).toHavePathname('/tasks');
  expect(screen.getByText('day 2026-12-31')).toBeTruthy();
  expect(mounted).toBe(1);
});

test('the tap that started the app shows its day once the user is known to be signed in', async () => {
  let signIn!: () => void;
  function Root() {
    const [signedIn, setSignedIn] = useState(false);
    signIn = () => setSignedIn(true);
    return (
      <Stack>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="settings" />
        </Stack.Protected>
      </Stack>
    );
  }
  function StartedByTap() {
    const router = useRouter();
    useEffect(() => router.dismissTo(href('/tasks?day=2026-12-31')), [router]);
    return <TabsLayout />;
  }
  await renderRouter({ ...routes, _layout: Root, '(tabs)/_layout': StartedByTap }, { initialUrl: '/' });
  expect(mounted).toBe(0);
  await act(async () => signIn());
  expect(screen).toHavePathname('/tasks');
  expect(screen.getByText('day 2026-12-31')).toBeTruthy();
  expect(mounted).toBe(1);
});
