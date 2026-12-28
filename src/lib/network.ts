/**
 * Online / offline detection for the offline reading mode (#83), without a
 * native module (so no new build):
 *
 * - A request that fails with a network error marks the app offline.
 * - While offline, a tiny request to Supabase's auth health endpoint runs every
 *   15 seconds and when the app comes to the foreground; any answer from the
 *   server means we're back online.
 *
 * TanStack Query's onlineManager holds the state: offline, queries keep their
 * cached (persisted) data and don't refetch. useIsOnline() is for the UI.
 */
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { onlineManager } from '@tanstack/react-query';

const PROBE_INTERVAL_MS = 15_000;
const PROBE_TIMEOUT_MS = 5_000;

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

let probeTimer: ReturnType<typeof setInterval> | undefined;

/** fetch failures in React Native ("Network request failed"), also when wrapped by supabase-js. */
export function isNetworkError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message: unknown }).message)
        : '';
  // Seen on Android: "Network request failed", "Fetch request has been canceled"
  // (our timeout), "name resolution failed" (no DNS, e.g. airplane mode).
  return /network request failed|failed to fetch|network error|fetch failed|aborted|cancell?ed|name resolution|unable to resolve host|timed? ?out/i.test(
    message
  );
}

async function probe() {
  if (!SUPABASE_URL) return;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    // Any HTTP answer, even an error status, means the network is back.
    await fetch(`${SUPABASE_URL}/auth/v1/health`, {
      headers: SUPABASE_ANON_KEY ? { apikey: SUPABASE_ANON_KEY } : undefined,
      signal: controller.signal,
    });
    goOnline();
  } catch {
    goOffline();
  } finally {
    clearTimeout(timeout);
  }
}

function goOnline() {
  if (probeTimer) clearInterval(probeTimer);
  probeTimer = undefined;
  if (!onlineManager.isOnline()) onlineManager.setOnline(true);
}

function goOffline() {
  if (!onlineManager.isOnline()) return;
  onlineManager.setOnline(false);
  probeTimer = setInterval(probe, PROBE_INTERVAL_MS);
}

/** Call with any failed request's error; network errors switch to offline mode. */
export function reportRequestError(error: unknown) {
  if (isNetworkError(error)) goOffline();
}

// Coming back to the app is a good moment to check again.
AppState.addEventListener('change', (state) => {
  if (state === 'active' && !onlineManager.isOnline()) void probe();
});

/** Asks the server now, for actions whose own request can't tell (e.g. #87). */
export async function checkIsOnline(): Promise<boolean> {
  await probe();
  return onlineManager.isOnline();
}

export function useIsOnline(): boolean {
  return useSyncExternalStore(onlineManager.subscribe.bind(onlineManager), () => onlineManager.isOnline());
}
