/**
 * The password rules under a new password field (#84). Each turns green with
 * a tick once met; after a failed submit the unmet ones turn red with a cross.
 * The icon changes too, so it doesn't rely on colour alone.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation, type TranslationKey } from '@/localization';
import { PASSWORD_RULES } from '@/lib/validation/password';

export function PasswordRequirements({ password, showErrors = false }: { password: string; showErrors?: boolean }) {
  const theme = useTheme();
  const { t } = useTranslation();

  return (
    <View style={styles.list} accessibilityRole="summary" accessibilityLabel={t('auth.passwordRulesTitle')}>
      {PASSWORD_RULES.map(({ key, test }) => {
        const met = test(password);
        const failed = !met && showErrors;
        const color = met ? theme.success : failed ? theme.error : theme.textSecondary;
        const label = t(`auth.passwordRule.${key}` as TranslationKey);
        return (
          <View
            key={key}
            style={styles.row}
            accessible
            accessibilityLabel={`${label}: ${t(met ? 'auth.passwordRuleMet' : 'auth.passwordRuleNotMet')}`}
          >
            <IconSymbol name={met ? 'checkmark.circle' : failed ? 'xmark.circle' : 'circle'} size={16} color={color} filled={met || failed} />
            <ThemedText type="small" style={{ color }}>
              {label}
            </ThemedText>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 4,
    marginTop: -4,
    marginBottom: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
});
