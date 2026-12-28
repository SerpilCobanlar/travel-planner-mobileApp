/**
 * Crash and error reporting with Sentry (#36).
 *
 * Off unless EXPO_PUBLIC_SENTRY_DSN is set, so local setups without a Sentry
 * project keep working. Events are tagged by where they come from:
 * "development" (dev builds), "preview" (tester builds) or "production",
 * set per EAS build profile in eas.json (EXPO_PUBLIC_APP_ENV).
 *
 * Personal data stays on the device: no IP or default PII, emails are masked
 * and query strings (e.g. `username=eq.…` in Supabase requests) are dropped.
 * Only the account's random user id is attached, to tell testers apart.
 */
import * as Sentry from '@sentry/react-native';
import type { Breadcrumb, ErrorEvent } from '@sentry/react-native';
import { isRunningInExpoGo } from 'expo';

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
const environment = __DEV__ ? 'development' : (process.env.EXPO_PUBLIC_APP_ENV ?? 'production');

/** Names transactions after expo-router routes (e.g. `trips/[id]`). */
export const navigationIntegration = Sentry.reactNavigationIntegration({
  enableTimeToInitialDisplay: !isRunningInExpoGo(),
});

/** False without a DSN: nothing is sent, feedback included. */
export const sentryEnabled = !!dsn;

const EMAIL = /[^\s@"'<>()]+@[^\s@"'<>()]+\.[a-z]{2,}/gi;

export function maskEmails(text: string): string;
export function maskEmails(text: string | undefined): string | undefined;
export function maskEmails(text: string | undefined) {
  return text?.replace(EMAIL, '[email]');
}

function stripQuery(url: string): string {
  const cut = url.search(/[?#]/);
  return cut === -1 ? url : url.slice(0, cut);
}

const RECENT_ERROR_MS = 30 * 60 * 1000;
let lastError: { id: string; at: number } | null = null;

/** The last error sent in this session, if recent; bug reports link to it (#87). */
export function recentErrorId(): string | undefined {
  return lastError && Date.now() - lastError.at < RECENT_ERROR_MS ? lastError.id : undefined;
}

function scrubEvent(event: ErrorEvent): ErrorEvent {
  if (event.event_id) lastError = { id: event.event_id, at: Date.now() };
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
  const data = breadcrumb.data;
  if (!data) return breadcrumb;
  const { url, arguments: args } = data;
  breadcrumb.data = {
    ...data,
    ...(typeof url === 'string' && { url: stripQuery(url) }),
    // console.* breadcrumbs keep the logged values here.
    ...(Array.isArray(args) && {
      arguments: args.map((arg: unknown) => (typeof arg === 'string' ? maskEmails(arg) : arg)),
    }),
  };
  return breadcrumb;
}

/** Call once at startup, before the first render. */
export function initSentry() {
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment,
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
