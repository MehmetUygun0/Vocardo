import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import { API_BASE_URL } from '@/src/config';
import { AuthSession, TokenResponse } from '@/src/types/auth';

const AUTH_SESSION_STORAGE_KEY = 'auth_session_v1';

let memorySession: AuthSession | null = null;
let refreshPromise: Promise<RefreshSessionResult> | null = null;
let secureStoreAvailablePromise: Promise<boolean> | null = null;
const sessionClearedListeners = new Set<() => void>();
const sessionUpdatedListeners = new Set<(session: AuthSession) => void>();

type RefreshSessionResult =
  | { status: 'refreshed'; session: AuthSession }
  | { status: 'invalid'; session: null }
  | { status: 'transient-error'; session: AuthSession };

export function subscribeToAuthSessionCleared(listener: () => void) {
  sessionClearedListeners.add(listener);

  return () => {
    sessionClearedListeners.delete(listener);
  };
}

export function subscribeToAuthSessionUpdated(listener: (session: AuthSession) => void) {
  sessionUpdatedListeners.add(listener);

  return () => {
    sessionUpdatedListeners.delete(listener);
  };
}

export function getLatestAccessToken() {
  return memorySession?.accessToken ?? null;
}

export async function getAuthSession() {
  if (memorySession) {
    return memorySession;
  }

  const savedValue = await getStoredSessionValue();

  if (!savedValue) {
    return null;
  }

  try {
    const parsedValue = JSON.parse(savedValue) as AuthSession;
    memorySession = parsedValue;
    return parsedValue;
  } catch {
    await removeStoredSessionValue();
    memorySession = null;
    return null;
  }
}

export async function saveAuthSession(session: AuthSession) {
  memorySession = session;
  await setStoredSessionValue(JSON.stringify(session));

  sessionUpdatedListeners.forEach((listener) => {
    try {
      listener(session);
    } catch {
      // Bir dinleyicinin hatası diğer oturum güncelleme işlemlerini engellememeli.
    }
  });
}

export async function clearAuthSession() {
  memorySession = null;
  await removeStoredSessionValue();

  sessionClearedListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Bir dinleyicinin hatası diğer oturum temizleme işlemlerini engellememeli.
    }
  });
}

async function getStoredSessionValue() {
  if (!(await isSecureStoreAvailable())) {
    return AsyncStorage.getItem(AUTH_SESSION_STORAGE_KEY);
  }

  const secureValue = await SecureStore.getItemAsync(AUTH_SESSION_STORAGE_KEY);
  if (secureValue) {
    return secureValue;
  }

  const legacyValue = await AsyncStorage.getItem(AUTH_SESSION_STORAGE_KEY);
  if (legacyValue) {
    await SecureStore.setItemAsync(AUTH_SESSION_STORAGE_KEY, legacyValue);
    await AsyncStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
  }

  return legacyValue;
}

async function setStoredSessionValue(value: string) {
  if (!(await isSecureStoreAvailable())) {
    await AsyncStorage.setItem(AUTH_SESSION_STORAGE_KEY, value);
    return;
  }

  await SecureStore.setItemAsync(AUTH_SESSION_STORAGE_KEY, value);
  await AsyncStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
}

async function removeStoredSessionValue() {
  if (await isSecureStoreAvailable()) {
    await SecureStore.deleteItemAsync(AUTH_SESSION_STORAGE_KEY);
  }

  await AsyncStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
}

async function isSecureStoreAvailable() {
  secureStoreAvailablePromise ??= SecureStore.isAvailableAsync().catch(() => false);
  return secureStoreAvailablePromise;
}

export async function refreshStoredSessionDetailed(): Promise<RefreshSessionResult> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async (): Promise<RefreshSessionResult> => {
    const currentSession = await getAuthSession();

    if (!currentSession?.refreshToken) {
      return { status: 'invalid', session: null };
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/User/refresh`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ refreshToken: currentSession.refreshToken }),
      });

      if (response.status === 400 || response.status === 401) {
        await clearAuthSession();
        return { status: 'invalid', session: null };
      }

      if (!response.ok) {
        return { status: 'transient-error', session: currentSession };
      }

      const nextTokens = (await response.json()) as TokenResponse;
      if (!nextTokens?.accessToken || !nextTokens?.refreshToken) {
        return { status: 'transient-error', session: currentSession };
      }

      const nextSession: AuthSession = {
        userName: currentSession.userName,
        accessToken: nextTokens.accessToken,
        refreshToken: nextTokens.refreshToken,
      };

      await saveAuthSession(nextSession);
      return { status: 'refreshed', session: nextSession };
    } catch {
      return { status: 'transient-error', session: currentSession };
    }
  })();

  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
}

export async function refreshStoredSession() {
  const result = await refreshStoredSessionDetailed();
  return result.session;
}
