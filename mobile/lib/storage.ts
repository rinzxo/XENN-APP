import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const TOKEN_KEY = 'xensy_token';
const LANG_KEY = 'xensy_lang';
const AUTO_HASH_CLAUDE_KEY = 'xensy_auto_hash_claude';

async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  }
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function setItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
    } catch {
      // Ignore web storage restrictions.
    }
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function deleteItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
    } catch {
      // Ignore web storage restrictions.
    }
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export const getStoredToken = () => getItem(TOKEN_KEY);
export const setStoredToken = (token: string) => setItem(TOKEN_KEY, token);
export const clearStoredToken = () => deleteItem(TOKEN_KEY);

export const getStoredLang = async (): Promise<'id' | 'en'> => {
  const v = await getItem(LANG_KEY);
  return v === 'en' ? 'en' : 'id';
};
export const setStoredLang = (lang: 'id' | 'en') => setItem(LANG_KEY, lang);

export const getAutoHashClaude = async (): Promise<boolean> => (await getItem(AUTO_HASH_CLAUDE_KEY)) !== '0';
export const setAutoHashClaude = (enabled: boolean) => setItem(AUTO_HASH_CLAUDE_KEY, enabled ? '1' : '0');

