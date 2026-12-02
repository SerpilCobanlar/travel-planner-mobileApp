import { useEffect } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { LanguagePreference } from '@/context/PreferencesContext';
import { supabase } from '@/lib/supabaseClient';

/**
 * Keeps the signed-in user's `language` metadata in step with the app language,
 * so Supabase auth emails (confirmation, password reset) are sent in that
 * language (#61). The templates read it as `.Data.language`; see
 * supabase/templates/. New accounts get it at sign up.
 *
 * Pass `null` until the saved preference has loaded, so the default doesn't
 * overwrite it.
 */
export function useEmailLanguageSync(session: Session | null, language: LanguagePreference | null) {
  const userId = session?.user.id;
  const stored = session?.user.user_metadata?.language;

  useEffect(() => {
    if (!userId || !language || stored === language) return;
    // Not critical: on failure the next email falls back to the stored language.
    supabase.auth.updateUser({ data: { language } });
  }, [userId, stored, language]);
}
