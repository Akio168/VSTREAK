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

const IV_HEX_LENGTH = 32; // 16-byte initial counter

/**
 * One AES-256 key per storage key lives in the secret store (Keychain/Keystore) and is created once, then reused.
 * Every write uses a fresh random initial counter, stored in front of the ciphertext, so the key is never paired
 * with a reused counter and a crash between the two writes can never leave a value the stored key cannot decrypt.
 * CTR mode gives no integrity: protection rests on the key staying in the Keychain/Keystore.
 */
export function createLargeSecureStore({ secret, plain, randomBytes }: Deps): KeyValueStore {
  const cipher = (key: Uint8Array, iv: Uint8Array) => new aesjs.ModeOfOperation.ctr(key, new aesjs.Counter(iv));

  return {
    async getItem(key) {
      try {
        const stored = await plain.getItem(key);
        if (stored === null || stored.length <= IV_HEX_LENGTH) return null;
        const keyHex = await secret.getItem(key);
        if (keyHex === null) return null;
        const iv = fromHex(stored.slice(0, IV_HEX_LENGTH));
        const bytes = cipher(fromHex(keyHex), iv).decrypt(fromHex(stored.slice(IV_HEX_LENGTH)));
        return aesjs.utils.utf8.fromBytes(bytes);
      } catch {
        return null;
      }
    },
    async setItem(key, value) {
      let keyHex = await secret.getItem(key);
      if (keyHex === null) {
        keyHex = toHex(randomBytes(32));
        await secret.setItem(key, keyHex);
      }
      const iv = randomBytes(16);
      const encrypted = cipher(fromHex(keyHex), iv).encrypt(aesjs.utils.utf8.toBytes(value));
      await plain.setItem(key, toHex(iv) + toHex(encrypted));
    },
    async removeItem(key) {
      await plain.removeItem(key);
      await secret.removeItem(key);
    },
  };
}
