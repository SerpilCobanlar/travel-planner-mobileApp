/**
 * Password rules (#84), the same on sign-up, password reset and (#86)
 * password change. They match the Supabase Auth settings
 * (minimum_password_length = 8, password_requirements =
 * "lower_upper_letters_digits"), which check the ASCII letters A-Z and a-z,
 * so "Ş" or "ı" don't count as an upper or lower case letter.
 * No symbols: they are hard to type on a phone.
 */
import { z } from 'zod';

export type PasswordRuleKey = 'length' | 'upper' | 'lower' | 'digit';

export const PASSWORD_MIN_LENGTH = 8;

export const PASSWORD_RULES: readonly { key: PasswordRuleKey; test: (password: string) => boolean }[] = [
  { key: 'length', test: (p) => p.length >= PASSWORD_MIN_LENGTH },
  { key: 'upper', test: (p) => /[A-Z]/.test(p) },
  { key: 'lower', test: (p) => /[a-z]/.test(p) },
  { key: 'digit', test: (p) => /[0-9]/.test(p) },
];

export function meetsPasswordRules(password: string): boolean {
  return PASSWORD_RULES.every((rule) => rule.test(password));
}

/** A new password; the message is a translation key. */
export const newPasswordSchema = z.string().refine(meetsPasswordRules, 'auth.passwordRules');

/** Supabase's answer when a password breaks its rules. */
export function isWeakPasswordError(error: { code?: string; message?: string } | null | undefined): boolean {
  return error?.code === 'weak_password' || /weak|password should/i.test(error?.message ?? '');
}
