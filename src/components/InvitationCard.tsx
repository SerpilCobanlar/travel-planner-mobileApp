import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ThemedText } from '@/components/themed-text';
import { useTranslation } from '@/localization';
import { useTheme } from '@/hooks/use-theme';
import { formatDayRangeLabel } from '@/lib/date';
import type { ReceivedInvitation } from '@/lib/tripInvitations';

interface InvitationCardProps {
  invitation: ReceivedInvitation;
  busy: boolean;
  onAccept: () => void;
  onDecline: () => void;
}

/** A trip invitation on My Trips (#58): who invited me, to what, and with which permission. */
export function InvitationCard({ invitation, busy, onAccept, onDecline }: InvitationCardProps) {
  const { t, language } = useTranslation();
  const theme = useTheme();
  const role = invitation.role === 'editor' ? t('members.roleEditor') : t('members.roleViewer');

  return (
    <Card style={[styles.card, { borderColor: theme.primary }]}>
      <ThemedText type="small" themeColor="textSecondary">
        {t('members.invitationFrom').replace('{username}', invitation.invitedByUsername)}
      </ThemedText>
      <ThemedText type="smallBold" style={styles.title} numberOfLines={2}>
        {invitation.tripTitle}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {formatDayRangeLabel(invitation.startDate, invitation.endDate, language)} ·{' '}
        {t('members.invitationRole').replace('{role}', role)}
      </ThemedText>

      <View style={styles.actions}>
        <Button
          title={t('members.decline')}
          variant="outline"
          onPress={onDecline}
          disabled={busy}
          style={styles.action}
        />
        <Button title={t('members.accept')} onPress={onAccept} loading={busy} style={styles.action} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    marginBottom: 12,
    gap: 2,
  },
  title: {
    fontSize: 17,
    marginVertical: 2,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  action: {
    flex: 1,
    height: 40,
  },
});
