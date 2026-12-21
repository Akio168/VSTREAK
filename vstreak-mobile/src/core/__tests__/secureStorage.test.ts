import { createLargeSecureStore, type KeyValueStore } from '@/core/supabase/secureStorage';

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => void data.set(k, v),
    removeItem: async (k) => void data.delete(k),
  };
}

let counter = 0;
const randomBytes = (n: number) => Uint8Array.from({ length: n }, () => (counter++ * 37) % 256);

function setup() {
  const secret = memoryStore();
  const plain = memoryStore();
  return { secret, plain, store: createLargeSecureStore({ secret, plain, randomBytes }) };
}

const longValue = JSON.stringify({ token: 'x'.repeat(5000), user: 'é ünïcode ✓' });

test('round-trips a value larger than 2 KB', async () => {
  const { store } = setup();
  await store.setItem('sb-session', longValue);
  expect(await store.getItem('sb-session')).toBe(longValue);
});

test('the plain store never holds the plaintext', async () => {
  const { store, plain } = setup();
  await store.setItem('sb-session', longValue);
  expect(plain.data.get('sb-session')).toBeDefined();
  expect(plain.data.get('sb-session')).not.toContain('xxxx');
});

test('returns null for a missing key', async () => {
  const { store } = setup();
  expect(await store.getItem('nope')).toBeNull();
});

test('returns null if the secret key is gone', async () => {
  const { store, secret } = setup();
  await store.setItem('k', 'value');
  secret.data.clear();
  expect(await store.getItem('k')).toBeNull();
});

test('removeItem clears both stores', async () => {
  const { store, secret, plain } = setup();
  await store.setItem('k', 'value');
  await store.removeItem('k');
  expect(plain.data.size).toBe(0);
  expect(secret.data.size).toBe(0);
});

test('overwriting a key replaces the value', async () => {
  const { store } = setup();
  await store.setItem('k', 'one');
  await store.setItem('k', 'two');
  expect(await store.getItem('k')).toBe('two');
});
