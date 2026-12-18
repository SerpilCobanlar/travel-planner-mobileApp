import { copyText, systemShowsCopy } from '@/lib/clipboard';
import { useState } from 'react';
import { ActivityIndicator, Pressable, Share, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { showDialog } from '@/components/ui/Dialog';
import { IconSymbol, type IconSymbolName } from '@/components/ui/IconSymbol';
import { SegmentedRow } from '@/components/ui/ToggleRow';
import { useTheme } from '@/hooks/use-theme';
import { LINK_DAYS, type InviteLink, type LinkDays } from '@/lib/inviteLinks';
import { useCreateInviteLink, useDeleteInviteLink, useInviteLinks } from '@/lib/queries/inviteLinks';
import type { AssignableTripRole, TripMember } from '@/lib/tripMembers';
import { useTranslation } from '@/localization';
import { joinPageUrl } from '@/constants/site';

const DAY_MS = 24 * 60 * 60_000;

/**
 * Owner only: invite links (#82). Make a link with a role and an expiry,
 * send it, see who joined through it, delete it to stop it working.
 */
export function InviteLinksSection({
  tripId,
  tripTitle,
  members,
}: {
  tripId: string;
  tripTitle: string;
  members: TripMember[];
}) {
  const theme = useTheme();
  const { t, language } = useTranslation();
  const linksQuery = useInviteLinks(tripId);
  const createLink = useCreateInviteLink(tripId);
  const deleteLink = useDeleteInviteLink(tripId);
  const [creating, setCreating] = useState(false);
  const [role, setRole] = useState<AssignableTripRole>('editor');
  const [days, setDays] = useState<LinkDays>(7);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  // Days left are counted from when the list was loaded (it reloads after a
  // new link), so a fresh 7-day link reads "7 days", not 8.
  const now = linksQuery.dataUpdatedAt;

  const links = linksQuery.data ?? [];
  const message = (link: InviteLink) =>
    t('inviteLinks.message').replace('{trip}', tripTitle).replace('{url}', joinPageUrl(link.token, language));

  const send = (link: InviteLink) => {
    Share.share({ message: message(link) }).catch(() => {});
  };

  const copy = (link: InviteLink) => {
    copyText(joinPageUrl(link.token, language))
      .then(() => {
        if (systemShowsCopy) return;
        setCopiedId(link.id);
        setTimeout(() => setCopiedId((id) => (id === link.id ? null : id)), 2000);
      })
      .catch(() => showDialog(t('auth.error'), t('reservations.copyError')));
  };

  const create = () =>
    createLink.mutate(
      { role, days },
      {
        onSuccess: (link) => {
          setCreating(false);
          send(link);
        },
        onError: () => showDialog(t('auth.error'), t('inviteLinks.createError')),
      }
    );

  const confirmDelete = (link: InviteLink) =>
    showDialog(t('inviteLinks.deleteTitle'), t('inviteLinks.deleteMessage'), [
      { text: t('trip.cancel'), style: 'cancel' },
      {
        text: t('trip.delete'),
        style: 'destructive',
        onPress: () =>
          deleteLink.mutate(link.id, { onError: () => showDialog(t('auth.error'), t('inviteLinks.deleteError')) }),
      },
    ]);

  const roleLabel = (r: AssignableTripRole) => (r === 'editor' ? t('members.roleEditor') : t('members.roleViewer'));

  const expiryText = (link: InviteLink) => {
    const left = Date.parse(link.expiresAt) - now;
    if (left <= 0) return t('inviteLinks.expired');
    const daysLeft = Math.ceil(left / DAY_MS);
    if (left < DAY_MS) return t('inviteLinks.hoursLeft').replace('{n}', String(Math.ceil(left / (60 * 60_000))));
    return t('inviteLinks.daysLeft').replace('{n}', String(daysLeft));
  };

  const action = (icon: IconSymbolName, label: string, onPress: () => void, color: string = theme.primary) => (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      style={({ pressed }) => [styles.action, pressed && styles.pressed]}
    >
      <IconSymbol name={icon} size={16} color={color} />
      <ThemedText type="smallBold" style={{ color }}>
        {label}
      </ThemedText>
    </Pressable>
  );

  return (
    <View style={styles.section}>
      <ThemedText type="smallBold">{t('inviteLinks.title')}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
        {t('inviteLinks.hint')}
      </ThemedText>

      {linksQuery.isPending ? <ActivityIndicator color={theme.primary} style={styles.loading} /> : null}

      {links.map((link) => {
        const expired = Date.parse(link.expiresAt) <= now;
        const joined = members.filter((m) => m.inviteLinkId === link.id).map((m) => `@${m.username}`);
        const busy = deleteLink.isPending && deleteLink.variables === link.id;
        return (
          <Card key={link.id} style={styles.card}>
            <View style={styles.cardTop}>
              <View style={[styles.roleChip, { backgroundColor: theme.backgroundSelected }]}>
                <ThemedText type="small">{roleLabel(link.role)}</ThemedText>
              </View>
              <ThemedText type="small" themeColor={expired ? 'error' : 'textSecondary'} style={styles.grow}>
                {expiryText(link)}
              </ThemedText>
              {busy ? <ActivityIndicator size="small" color={theme.primary} /> : null}
            </View>
            <ThemedText type="small" themeColor="textSecondary">
              {joined.length
                ? t('inviteLinks.joined').replace('{names}', joined.join(', '))
                : t('inviteLinks.noneJoined')}
            </ThemedText>
            <View style={[styles.actions, { borderTopColor: theme.border }]}>
              {!expired ? action('share', t('inviteLinks.send'), () => send(link)) : null}
              {!expired
                ? action(
                    copiedId === link.id ? 'checkmark' : 'doc.on.doc',
                    copiedId === link.id ? t('reservations.copied') : t('reservations.shareCopy'),
                    () => copy(link)
                  )
                : null}
              {action('trash', t('trip.delete'), () => confirmDelete(link), theme.error)}
            </View>
          </Card>
        );
      })}

      <Button
        title={t('inviteLinks.create')}
        icon="link"
        variant="outline"
        onPress={() => setCreating(true)}
        style={styles.createButton}
      />

      <BottomSheet
        visible={creating}
        title={t('inviteLinks.create')}
        hint={t('inviteLinks.createHint')}
        onClose={() => setCreating(false)}
      >
        <ThemedText type="smallBold" style={styles.label}>
          {t('inviteLinks.roleLabel')}
        </ThemedText>
        <SegmentedRow
          options={[
            { value: 'viewer' as AssignableTripRole, label: t('members.roleViewer') },
            { value: 'editor' as AssignableTripRole, label: t('members.roleEditor') },
          ]}
          value={role}
          onValueChange={setRole}
          style={styles.segment}
        />
        <ThemedText type="smallBold" style={styles.label}>
          {t('inviteLinks.validLabel')}
        </ThemedText>
        <SegmentedRow
          options={LINK_DAYS.map((d) => ({
            value: d,
            label: d === 1 ? t('inviteLinks.oneDay') : t('inviteLinks.days').replace('{n}', String(d)),
          }))}
          value={days}
          onValueChange={setDays}
          style={styles.segment}
        />
        <Button
          title={t('inviteLinks.createAndSend')}
          icon="share"
          onPress={create}
          loading={createLink.isPending}
          disabled={createLink.isPending}
          style={styles.sheetButton}
        />
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: 16,
  },
  hint: {
    marginTop: 2,
    marginBottom: 12,
  },
  loading: {
    marginVertical: 12,
  },
  card: {
    padding: 12,
    marginBottom: 8,
    gap: 8,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  roleChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  grow: {
    flex: 1,
  },
  actions: {
    flexDirection: 'row',
    gap: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pressed: {
    opacity: 0.6,
  },
  createButton: {
    marginTop: 4,
  },
  label: {
    marginTop: 4,
    marginBottom: 8,
  },
  segment: {
    marginTop: 0,
    marginBottom: 16,
  },
  sheetButton: {
    marginTop: 4,
  },
});
