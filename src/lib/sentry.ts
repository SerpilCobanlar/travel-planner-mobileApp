/**
 * Crash and error reporting with Sentry (#36).
 *
 * Off unless EXPO_PUBLIC_SENTRY_DSN is set, so local setups without a Sentry
 * project keep working. Events from dev builds are tagged "development" and
 * can be filtered out in Sentry.
 *
 * Personal data stays on the device: no IP or default PII, emails are masked
 * and query strings (e.g. `username=eq.…` in Supabase requests) are dropped.
 * Only the account's random user id is attached, to tell testers apart.
 */
import * as Sentry from '@sentry/react-native';
import type { Breadcrumb, ErrorEvent } from '@sentry/react-native';
import { isRunningInExpoGo } from 'expo';

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;

/** Names transactions after expo-router routes (e.g. `trips/[id]`). */
export const navigationIntegration = Sentry.reactNavigationIntegration({
  enableTimeToInitialDisplay: !isRunningInExpoGo(),
});

const EMAIL = /[^\s@"'<>()]+@[^\s@"'<>()]+\.[a-z]{2,}/gi;

function maskEmails(text: string): string;
function maskEmails(text: string | undefined): string | undefined;
function maskEmails(text: string | undefined) {
  return text?.replace(EMAIL, '[email]');
}

function stripQuery(url: string): string {
  const cut = url.search(/[?#]/);
  return cut === -1 ? url : url.slice(0, cut);
}

function scrubEvent(event: ErrorEvent): ErrorEvent {
  event.message = maskEmails(event.message);
  event.exception?.values?.forEach((value) => {
    value.value = maskEmails(value.value);
  });
  if (event.request?.url) event.request.url = stripQuery(event.request.url);
  if (event.request) delete event.request.query_string;
  return event;
}

function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
  breadcrumb.message = maskEmails(breadcrumb.message);
  const url = breadcrumb.data?.url;
  if (typeof url === 'string') breadcrumb.data = { ...breadcrumb.data, url: stripQuery(url) };
  return breadcrumb;
}

/** Call once at startup, before the first render. */
export function initSentry() {
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment: __DEV__ ? 'development' : 'production',
    sendDefaultPii: false,
    // A sample of screen loads and network calls is enough for a small test group.
    tracesSampleRate: 0.2,
    integrations: [navigationIntegration],
    beforeSend: scrubEvent,
    beforeBreadcrumb: scrubBreadcrumb,
  });
}

/** Attach (or clear) the signed-in account's id. Never the email or username. */
export function setSentryUser(userId: string | undefined) {
  if (!dsn) return;
  Sentry.setUser(userId ? { id: userId } : null);
}

export { Sentry };
