import { useCallback, useEffect, useRef } from 'react';
import { useFocusEffect } from 'expo-router';

/**
 * Refetch when a screen comes back into focus (not on first mount, where the
 * query already fetches). Keeps lists fresh after changes made by trip members
 * on other devices; changes made in this app are handled by query invalidation.
 *
 * `refetch` is read through a ref: callers often pass a new function on every
 * render, and depending on it would refetch on every render while focused.
 * That raced optimistic updates, e.g. a deleted plan came back for a moment.
 */
export function useRefreshOnFocus(refetch: () => unknown) {
  const firstFocus = useRef(true);
  const refetchRef = useRef(refetch);

  useEffect(() => {
    refetchRef.current = refetch;
  });

  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      refetchRef.current();
    }, [])
  );
}
