import * as aesjs from 'aes-js';

export type KeyValueStore = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};

type Deps = {
  /** Holds the per-value AES key (for example expo-secure-store). */
  secret: KeyValueStore;
  /** Holds the encrypted value (for example AsyncStorage). */
  plain: KeyValueStore;
  randomBytes: (n: number) => Uint8Array;
};

const toHex = (bytes: Uint8Array) => aesjs.utils.hex.fromBytes(bytes);
const fromHex = (hex: string) => aesjs.utils.hex.toBytes(hex);

export function createLargeSecureStore({ secret, plain, randomBytes }: Deps): KeyValueStore {
  // A fresh random key per stored value, so reusing the CTR counter is safe.
  const cipher = (key: Uint8Array) => new aesjs.ModeOfOperation.ctr(key, new aesjs.Counter(1));

  return {
    async getItem(key) {
      const encrypted = await plain.getItem(key);
      if (encrypted === null) return null;
      const keyHex = await secret.getItem(key);
      if (keyHex === null) return null;
      const bytes = cipher(fromHex(keyHex)).decrypt(fromHex(encrypted));
      return aesjs.utils.utf8.fromBytes(bytes);
    },
    async setItem(key, value) {
      const aesKey = randomBytes(32);
      const encrypted = cipher(aesKey).encrypt(aesjs.utils.utf8.toBytes(value));
      await secret.setItem(key, toHex(aesKey));
      await plain.setItem(key, toHex(encrypted));
    },
    async removeItem(key) {
      await plain.removeItem(key);
      await secret.removeItem(key);
    },
  };
}
