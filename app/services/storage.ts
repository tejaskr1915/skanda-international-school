import { Platform } from 'react-native';

const memoryStore = new Map<string, string>();

function getNativeAsyncStorage(): {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
} | null {
  try {
    // Optional dependency on native builds; falls back to in-memory map if not installed
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require('@react-native-async-storage/async-storage');
    return mod?.default || mod || null;
  } catch {
    return null;
  }
}

export const storage = {
  async getItem(key: string): Promise<string | null> {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return memoryStore.get(key) ?? null;
      }
    }
    const asyncStorage = getNativeAsyncStorage();
    if (asyncStorage) {
      try {
        return await asyncStorage.getItem(key);
      } catch {
        return memoryStore.get(key) ?? null;
      }
    }
    return memoryStore.get(key) ?? null;
  },

  async setItem(key: string, value: string): Promise<void> {
    memoryStore.set(key, value);
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(key, value);
        return;
      } catch {
        return;
      }
    }
    const asyncStorage = getNativeAsyncStorage();
    if (asyncStorage) {
      try {
        await asyncStorage.setItem(key, value);
      } catch {
        // Fallback already stored in memoryStore
      }
    }
  },

  async removeItem(key: string): Promise<void> {
    memoryStore.delete(key);
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.removeItem(key);
        return;
      } catch {
        return;
      }
    }
    const asyncStorage = getNativeAsyncStorage();
    if (asyncStorage) {
      try {
        await asyncStorage.removeItem(key);
      } catch {
        // Ignore
      }
    }
  },

  getItemSync(key: string): string | null {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return memoryStore.get(key) ?? null;
      }
    }
    return memoryStore.get(key) ?? null;
  }
};

export default storage;
