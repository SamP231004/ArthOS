import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { AppState } from 'react-native';
import { create } from 'zustand';

/**
 * App lock: fingerprint, face or the phone's screen lock (PIN, pattern, password) before ArthOS shows anything.
 * Off by default and stored on this device only. Android checks the fingerprint; the app only learns success or failure.
 * Home-screen widgets are outside the app and are not affected.
 */
const KEY = 'arthos-app-lock';

/** How long the app may sit in the background before it asks again (seconds). 0 = every time. */
export const LOCK_AFTER_OPTIONS = [
  { value: 0, label: 'Every time' },
  { value: 60, label: '1 min' },
  { value: 300, label: '5 min' },
  { value: 900, label: '15 min' },
] as const;
const DEFAULT_LOCK_AFTER = 60;

type Saved = { enabled: boolean; lockAfter: number };

type LockState = Saved & {
  loaded: boolean;
  locked: boolean;
  load: () => Promise<void>;
  /** Turns the lock on after a successful check, so nobody can lock themselves out by mistake. */
  enable: () => Promise<{ ok: boolean; error?: string }>;
  disable: () => void;
  setLockAfter: (seconds: number) => void;
  unlock: () => Promise<{ ok: boolean; error?: string }>;
};

let backgroundAt: number | null = null;
/** The system prompt (and especially the PIN/pattern screen) can send the app to the background for a moment. */
let authenticating = false;
/** A file or photo picker the app opened itself: coming back from it shouldn't ask again. */
let paused = false;

function persist(s: Saved) {
  SecureStore.setItemAsync(KEY, JSON.stringify(s)).catch(() => {});
}

/** What this phone can use: none, only its PIN/pattern, or a fingerprint/face as well. */
export async function lockSupport(): Promise<'none' | 'secret' | 'biometric'> {
  try {
    const level = await LocalAuthentication.getEnrolledLevelAsync();
    if (level === LocalAuthentication.SecurityLevel.NONE) return 'none';
    return level === LocalAuthentication.SecurityLevel.SECRET ? 'secret' : 'biometric';
  } catch {
    return 'none';
  }
}

async function check(promptMessage: string): Promise<{ ok: boolean; error?: string }> {
  authenticating = true;
  try {
    const r = await LocalAuthentication.authenticateAsync({ promptMessage, cancelLabel: 'Cancel', disableDeviceFallback: false });
    if (r.success) return { ok: true };
    if (r.error === 'user_cancel' || r.error === 'system_cancel' || r.error === 'app_cancel') return { ok: false };
    if (r.error === 'not_enrolled' || r.error === 'passcode_not_set' || r.error === 'not_available')
      return { ok: false, error: 'Set up a fingerprint or screen lock in your phone’s settings first.' };
    if (r.error === 'lockout') return { ok: false, error: 'Too many attempts. Try again in a little while, or use your phone’s PIN.' };
    return { ok: false, error: 'Couldn’t confirm it’s you. Try again.' };
  } catch {
    return { ok: false, error: 'Couldn’t confirm it’s you. Try again.' };
  } finally {
    // the app's own "active" event after the prompt closes must not count as a return from the background
    setTimeout(() => {
      authenticating = false;
    }, 800);
  }
}

export const useAppLock = create<LockState>((set, get) => ({
  enabled: false,
  lockAfter: DEFAULT_LOCK_AFTER,
  loaded: false,
  locked: false,
  load: async () => {
    let saved: Saved = { enabled: false, lockAfter: DEFAULT_LOCK_AFTER };
    try {
      const raw = await SecureStore.getItemAsync(KEY);
      if (raw) saved = { ...saved, ...JSON.parse(raw) };
    } catch {
      /* unreadable: stay unlocked with the lock off */
    }
    // a cold start always asks when the lock is on
    set({ ...saved, loaded: true, locked: saved.enabled });
  },
  enable: async () => {
    if ((await lockSupport()) === 'none') return { ok: false, error: 'Set up a fingerprint or screen lock in your phone’s settings first.' };
    const r = await check('Confirm to turn on app lock');
    if (r.ok) {
      set({ enabled: true, locked: false });
      persist({ enabled: true, lockAfter: get().lockAfter });
    }
    return r;
  },
  disable: () => {
    set({ enabled: false, locked: false });
    persist({ enabled: false, lockAfter: get().lockAfter });
  },
  setLockAfter: (seconds) => {
    set({ lockAfter: seconds });
    persist({ enabled: get().enabled, lockAfter: seconds });
  },
  unlock: async () => {
    // the phone's screen lock was removed since the lock was turned on: don't trap the user
    if ((await lockSupport()) === 'none') {
      get().disable();
      return { ok: true };
    }
    const r = await check('Unlock ArthOS');
    if (r.ok) set({ locked: false });
    return r;
  },
}));

/** Run a picker or other system screen the app opens itself without asking for the fingerprint on return. */
export async function withLockPaused<T>(fn: () => Promise<T>): Promise<T> {
  paused = true;
  try {
    return await fn();
  } finally {
    setTimeout(() => {
      paused = false;
    }, 800);
  }
}

/** Locks again when the app comes back after the chosen time in the background. Call once at startup. */
export function watchAppLock() {
  const sub = AppState.addEventListener('change', (state) => {
    if (authenticating || paused) return;
    if (state === 'background') {
      backgroundAt = Date.now();
    } else if (state === 'active' && backgroundAt != null) {
      const { enabled, lockAfter, locked } = useAppLock.getState();
      const away = Date.now() - backgroundAt;
      backgroundAt = null;
      if (enabled && !locked && away >= lockAfter * 1000) useAppLock.setState({ locked: true });
    }
  });
  return () => sub.remove();
}
