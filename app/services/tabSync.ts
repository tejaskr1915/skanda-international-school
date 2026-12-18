import { Platform } from 'react-native';

const CHANNEL_NAME = 'skanda_branch_sync';
const STORAGE_SYNC_KEY = 'skanda_branch_sync_event';

interface SyncPayload {
  resource: string;
  branchId: string;
  ts: number;
}

export function notifyBranchResourceChanged(resource: string, branchId?: string | null): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  const payload: SyncPayload = {
    resource,
    branchId: branchId || 'ALL',
    ts: Date.now()
  };

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      ch.postMessage(payload);
      ch.close();
    }
  } catch {
    // Ignore BroadcastChannel errors on restricted contexts
  }

  try {
    if (window.localStorage) {
      window.localStorage.setItem(STORAGE_SYNC_KEY, JSON.stringify(payload));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function subscribeBranchResourceChanged(
  resource: string,
  branchId: string | null | undefined,
  onChange: () => void
): () => void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return () => {};
  }

  const targetBranch = branchId || 'ALL';
  let lastNotifiedAt = 0;
  const triggerSafely = () => {
    const now = Date.now();
    if (now - lastNotifiedAt < 1500) return;
    lastNotifiedAt = now;
    onChange();
  };

  const matches = (payload: SyncPayload | null) => {
    if (!payload || payload.resource !== resource) return false;
    return payload.branchId === targetBranch || payload.branchId === 'ALL' || targetBranch === 'ALL';
  };

  let channel: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = (event) => {
        if (matches(event?.data)) {
          triggerSafely();
        }
      };
    }
  } catch {
    channel = null;
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_SYNC_KEY || !event.newValue) return;
    try {
      const parsed = JSON.parse(event.newValue) as SyncPayload;
      if (matches(parsed)) {
        triggerSafely();
      }
    } catch {
      // Ignore malformed storage payload
    }
  };
  window.addEventListener('storage', handleStorage);

  return () => {
    if (channel) {
      try {
        channel.close();
      } catch {
        // Ignore
      }
    }
    window.removeEventListener('storage', handleStorage);
  };
}
