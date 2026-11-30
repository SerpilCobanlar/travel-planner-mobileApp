/**
 * Password reset links (#52).
 *
 * The email link opens `travelplannermobileapp://reset-password#access_token=…`.
 * Expo Router navigates to /reset-password on its own, but by the time that
 * screen mounts the URL event has already fired, so the screen can't read the
 * tokens itself. This module listens from app start instead (imported by the
 * root layout), turns the link into a session and keeps the result for the
 * screen to read with `useRecoveryStatus()`.
 */
import { useSyncExternalStore } from 'react';
import * as Linking from 'expo-linking';
import { supabase } from '@/lib/supabaseClient';

/** idle = no reset link seen yet. */
export type RecoveryStatus = 'idle' | 'checking' | 'ready' | 'invalid';

let status: RecoveryStatus = 'idle';
let lastUrl: string | null = null;
const listeners = new Set<() => void>();

function setStatus(next: RecoveryStatus) {
  status = next;
  listeners.forEach((listener) => listener());
}

/**
 * Supabase appends the recovery session to the redirect URL:
 * implicit flow → `#access_token=…&refresh_token=…&type=recovery`,
 * PKCE flow → `?code=…`, failures → `#error=…&error_code=otp_expired`.
 */
function parseRecoveryUrl(url: string) {
  const [beforeHash, hash = ''] = url.split('#');
  const query = new URLSearchParams(beforeHash.split('?')[1] ?? '');
  const fragment = new URLSearchParams(hash);
  return {
    accessToken: fragment.get('access_token'),
    refreshToken: fragment.get('refresh_token'),
    code: query.get('code'),
    error: fragment.get('error') ?? query.get('error'),
  };
}

async function handleUrl(url: string | null) {
  if (!url || url === lastUrl || !url.includes('reset-password')) return;
  lastUrl = url;
  setStatus('checking');

  const { accessToken, refreshToken, code, error } = parseRecoveryUrl(url);
  if (error) {
    setStatus('invalid');
    return;
  }

  let sessionError: unknown = null;
  if (accessToken && refreshToken) {
    ({ error: sessionError } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    }));
  } else if (code) {
    ({ error: sessionError } = await supabase.auth.exchangeCodeForSession(code));
  } else {
    setStatus('invalid');
    return;
  }

  if (sessionError) {
    console.error('RESET_PASSWORD_SESSION_ERROR', sessionError);
    setStatus('invalid');
    return;
  }
  setStatus('ready');
}

let started = false;

/** Start listening for reset links (cold start and while the app is open). Call once at startup. */
export function listenForRecoveryLinks() {
  if (started) return;
  started = true;
  Linking.getInitialURL().then(handleUrl);
  Linking.addEventListener('url', ({ url }) => handleUrl(url));
}

export function useRecoveryStatus(): RecoveryStatus {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => status
  );
}
