import { AppState, AppStateStatus, Platform } from 'react-native';
import { getApiBaseUrl } from '../config/api';
import { storage } from './storage';

export const TOKEN_KEY = 'skanda_jwt_token';
export const TOKEN_UPDATED_AT_KEY = 'skanda_jwt_updated_at';
export const ACTIVE_BRANCH_KEY = 'skanda_active_branch_id';
export const SETUP_TOKEN_KEY = 'skanda_setup_token';

// Legacy keys migrated transparently if present
const LEGACY_PORTAL_TOKEN_KEY = 'skanda_portal_token';
const LEGACY_APPLICANT_TOKEN_KEY = 'skanda_token';

export const REFRESH_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes

let refreshTimer: ReturnType<typeof setInterval> | null = null;
let activeRefreshPromise: Promise<string | null> | null = null;
let onSessionExpiredCallback: (() => void) | null = null;
let visibilityListenerAttached = false;
let appStateSubscription: { remove: () => void } | null = null;

export function registerSessionExpiredHandler(cb: () => void): void {
  onSessionExpiredCallback = cb;
}

export async function saveToken(token: string): Promise<void> {
  const clean = String(token || '').trim();
  if (!clean) return;
  await storage.setItem(TOKEN_KEY, clean);
  await storage.setItem(TOKEN_UPDATED_AT_KEY, String(Date.now()));
  startTokenAutoRefresh();
}

export async function getToken(): Promise<string | null> {
  const token = await storage.getItem(TOKEN_KEY);
  if (token) return token;

  // Transparent migration from legacy keys if present
  const legacyPortal = await storage.getItem(LEGACY_PORTAL_TOKEN_KEY);
  if (legacyPortal) {
    await saveToken(legacyPortal);
    await storage.removeItem(LEGACY_PORTAL_TOKEN_KEY);
    return legacyPortal;
  }
  const legacyApplicant = await storage.getItem(LEGACY_APPLICANT_TOKEN_KEY);
  if (legacyApplicant) {
    await saveToken(legacyApplicant);
    await storage.removeItem(LEGACY_APPLICANT_TOKEN_KEY);
    return legacyApplicant;
  }
  return null;
}

export function getTokenSync(): string | null {
  return (
    storage.getItemSync(TOKEN_KEY) ||
    storage.getItemSync(LEGACY_PORTAL_TOKEN_KEY) ||
    storage.getItemSync(LEGACY_APPLICANT_TOKEN_KEY)
  );
}

export async function getActiveBranchId(): Promise<string | null> {
  return storage.getItem(ACTIVE_BRANCH_KEY);
}

export function getActiveBranchIdSync(): string | null {
  return storage.getItemSync(ACTIVE_BRANCH_KEY);
}

export async function setActiveBranchId(branchId: string | null): Promise<void> {
  if (branchId && String(branchId).trim()) {
    await storage.setItem(ACTIVE_BRANCH_KEY, String(branchId).trim());
  } else {
    await storage.removeItem(ACTIVE_BRANCH_KEY);
  }
}

export async function getSetupToken(): Promise<string | null> {
  return storage.getItem(SETUP_TOKEN_KEY);
}

export async function setSetupToken(token: string | null): Promise<void> {
  if (token && String(token).trim()) {
    await storage.setItem(SETUP_TOKEN_KEY, String(token).trim());
  } else {
    await storage.removeItem(SETUP_TOKEN_KEY);
  }
}

export async function clearToken(): Promise<void> {
  stopTokenAutoRefresh();
  await Promise.all([
    storage.removeItem(TOKEN_KEY),
    storage.removeItem(TOKEN_UPDATED_AT_KEY),
    storage.removeItem(LEGACY_PORTAL_TOKEN_KEY),
    storage.removeItem(LEGACY_APPLICANT_TOKEN_KEY)
  ]);
}

export async function isTokenDueForRefresh(): Promise<boolean> {
  const token = await getToken();
  if (!token) return false;
  const updatedAtRaw = await storage.getItem(TOKEN_UPDATED_AT_KEY);
  if (!updatedAtRaw) return false;
  const updatedAt = Number(updatedAtRaw);
  if (!Number.isFinite(updatedAt) || updatedAt <= 0) return false;
  return Date.now() - updatedAt >= REFRESH_INTERVAL_MS;
}

export async function refreshJwtToken(): Promise<string | null> {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    const currentToken = await getToken();
    if (!currentToken) return null;

    try {
      const response = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${currentToken}`
        }
      });

      if (response.status === 401 || response.status === 403) {
        await clearToken();
        if (onSessionExpiredCallback) {
          onSessionExpiredCallback();
        }
        return null;
      }

      if (!response.ok) {
        return null;
      }

      const data = await response.json().catch(() => ({}));
      if (data?.token) {
        await storage.setItem(TOKEN_KEY, String(data.token));
        await storage.setItem(TOKEN_UPDATED_AT_KEY, String(Date.now()));
        return String(data.token);
      }
      return null;
    } catch (err) {
      console.warn('[TokenManager] Failed to refresh JWT:', (err as Error)?.message || err);
      return null;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

const handleWebVisibilityChange = async () => {
  if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
    if (await isTokenDueForRefresh()) {
      await refreshJwtToken();
    }
  }
};

const handleNativeAppStateChange = async (nextState: AppStateStatus) => {
  if (nextState === 'active') {
    if (await isTokenDueForRefresh()) {
      await refreshJwtToken();
    }
  }
};

export function startTokenAutoRefresh(): void {
  stopTokenAutoRefresh();

  refreshTimer = setInterval(async () => {
    const token = await getToken();
    if (token) {
      await refreshJwtToken();
    }
  }, REFRESH_INTERVAL_MS);

  if (Platform.OS === 'web' && typeof document !== 'undefined' && !visibilityListenerAttached) {
    document.addEventListener('visibilitychange', handleWebVisibilityChange);
    visibilityListenerAttached = true;
  } else if (Platform.OS !== 'web' && !appStateSubscription) {
    appStateSubscription = AppState.addEventListener('change', handleNativeAppStateChange);
  }
}

export function stopTokenAutoRefresh(): void {
  if (refreshTimer) {
    clearInterval(refreshTimer);
    refreshTimer = null;
  }
  if (Platform.OS === 'web' && typeof document !== 'undefined' && visibilityListenerAttached) {
    document.removeEventListener('visibilitychange', handleWebVisibilityChange);
    visibilityListenerAttached = false;
  }
  if (appStateSubscription) {
    appStateSubscription.remove();
    appStateSubscription = null;
  }
}
