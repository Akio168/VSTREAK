import * as aesjs from 'aes-js';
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
  const stored = plain.data.get('sb-session');
  expect(stored).not.toBe(longValue);
  expect(stored).not.toBe(aesjs.utils.hex.fromBytes(aesjs.utils.utf8.toBytes(longValue)));
  expect(stored).not.toContain(aesjs.utils.hex.fromBytes(aesjs.utils.utf8.toBytes('xxxxxxxx')));
});

test('overwriting a key keeps the AES key stable and the latest value decrypts', async () => {
  const { store, secret, plain } = setup();
  await store.setItem('k', 'one');
  const keyAfterFirst = secret.data.get('k');
  const firstStored = plain.data.get('k');
  await store.setItem('k', 'two');
  expect(secret.data.get('k')).toBe(keyAfterFirst);
  expect(plain.data.get('k')).not.toBe(firstStored);
  expect(await store.getItem('k')).toBe('two');
});

test('survives a crash between the two writes of an overwrite', async () => {
  const { store, secret, plain } = setup();
  await store.setItem('k', 'one');
  const previousPlain = plain.data.get('k') as string;
  await store.setItem('k', 'two');
  // Simulate the process dying after the secret write but before the plain write.
  plain.data.set('k', previousPlain);
  expect(secret.data.has('k')).toBe(true);
  expect(await store.getItem('k')).toBe('one');
});

test.each([['not hex at all!'], ['abc'], ['zz'.repeat(40)], ['']])('returns null for a corrupt plain value %j', async (bad) => {
  const { store, plain } = setup();
  await store.setItem('k', 'value');
  plain.data.set('k', bad);
  expect(await store.getItem('k')).toBeNull();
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
