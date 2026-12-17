/**
 * TanStack Query client (#33), kept on the device for offline reading (#83).
 *
 * React Native has no window focus event, so we tell TanStack Query that the
 * app is "focused" when it returns to the foreground; stale queries refetch then.
 *
 * Persistence: the trip data in the cache (trip lists, and per trip its row,
 * days, plans and ideas, attachments list, reservation details, list, role)
 * is written to AsyncStorage and restored at start, so the app opens with the
 * last copy even without internet. Kept for 7 days, dropped when the app
 * version changes, and removed on sign-out (clearPersistedCache).
 */
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { focusManager, MutationCache, QueryCache, QueryClient, type Query } from '@tanstack/react-query';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import type { PersistQueryClientOptions } from '@tanstack/react-query-persist-client';
import { isNetworkError, reportRequestError } from '@/lib/network';

const PERSIST_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: reportRequestError }),
  mutationCache: new MutationCache({ onError: reportRequestError }),
  defaultOptions: {
    queries: {
      // Data is shared between screens; consider it fresh for 30s to avoid
      // refetching when navigating back and forth.
      staleTime: 30_000,
      // Kept in memory as long as on disk, so restored data isn't dropped.
      gcTime: PERSIST_MAX_AGE,
      // A network error switches to offline mode at once (#83); retrying it
      // would only make that wait longer.
      retry: (failureCount, error) => !isNetworkError(error) && failureCount < 1,
    },
    mutations: {
      // Writes are never queued while offline (#83): they run and fail at once,
      // instead of being sent later over someone else's changes.
      networkMode: 'always',
    },
  },
});

if (Platform.OS !== 'web') {
  focusManager.setEventListener((handleFocus) => {
    const subscription = AppState.addEventListener('change', (state) => {
      handleFocus(state === 'active');
    });
    return () => subscription.remove();
  });
}

const persister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: 'tripath-query-cache',
  // Write at most once a second while data is changing.
  throttleTime: 1000,
});

/** Trip data only: not Discover (other people's trips), routes, weather or signed URLs. */
const PERSISTED_ROOTS = new Set(['trips', 'trip', 'profile']);

function shouldPersist(query: Query) {
  return query.state.status === 'success' && PERSISTED_ROOTS.has(String(query.queryKey[0]));
}

export const persistOptions: Omit<PersistQueryClientOptions, 'queryClient'> = {
  persister,
  maxAge: PERSIST_MAX_AGE,
  // A new app version may change what the cache holds; start fresh then.
  buster: Constants.expoConfig?.version ?? 'dev',
  dehydrateOptions: { shouldDehydrateQuery: shouldPersist },
};

/** Removes the stored copy of the cache (sign-out, account deletion). */
export async function clearPersistedCache() {
  await persister.removeClient();
}
