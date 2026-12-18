import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { showDialog } from '@/components/ui/Dialog';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { useTheme } from '@/hooks/use-theme';
import {
  addToCalendar,
  getCalendarAccess,
  getSavedCalendarId,
  requestCalendarAccess,
  writableCalendars,
  type CalendarEventSpec,
} from '@/lib/calendarExport';
import { useTranslation } from '@/localization';

/**
 * Pick one of the phone's calendars and add the given events to it (#80).
 * Asks for calendar access first; the permission prompt itself is Android's.
 */
export function CalendarExportSheet({
  visible,
  onClose,
  events,
  summary,
}: {
  visible: boolean;
  onClose: () => void;
  events: CalendarEventSpec[];
  /** What is being added, e.g. "The trip and 4 reservations". */
  summary: string;
}) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Read again on every opening: access may have been changed in Settings.
  const query = useQuery({
    queryKey: ['device-calendars'],
    queryFn: async () => {
      const access = await getCalendarAccess();
      if (access !== 'granted') return { access, calendars: [], saved: null };
      const [calendars, saved] = await Promise.all([writableCalendars(), getSavedCalendarId()]);
      return { access, calendars, saved };
    },
    enabled: visible,
    staleTime: 0,
    gcTime: 0,
  });
  const calendars = query.data?.calendars ?? [];
  const has = (id: string | null | undefined) => !!id && calendars.some((c) => c.id === id);
  const selectedId = has(pickedId) ? pickedId : has(query.data?.saved) ? query.data!.saved : (calendars[0]?.id ?? null);

  const askAccess = async () => {
    await requestCalendarAccess().catch(() => null);
    await query.refetch();
  };

  const close = () => {
    setPickedId(null);
    onClose();
  };

  const add = async () => {
    if (!selectedId) return;
    setBusy(true);
    try {
      const result = await addToCalendar(events, selectedId);
      close();
      const lines = [
        result.added ? t('calendar.addedCount').replace('{n}', String(result.added)) : null,
        result.updated ? t('calendar.updatedCount').replace('{n}', String(result.updated)) : null,
        result.failed ? t('calendar.failedCount').replace('{n}', String(result.failed)) : null,
      ].filter(Boolean);
      showDialog(
        result.failed && !result.added && !result.updated ? t('auth.error') : t('calendar.doneTitle'),
        lines.join('\n')
      );
    } catch (err) {
      console.error('CALENDAR_EXPORT_ERROR', err);
      showDialog(t('auth.error'), t('calendar.error'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet visible={visible} title={t('calendar.add')} hint={summary} onClose={close}>
      {query.isPending ? (
        <ActivityIndicator color={theme.primary} style={styles.loading} />
      ) : query.isError ? (
        <ThemedText themeColor="error">{t('calendar.error')}</ThemedText>
      ) : query.data.access !== 'granted' ? (
        <View style={styles.access}>
          <View style={[styles.accessIcon, { backgroundColor: theme.primarySoft }]}>
            <IconSymbol name="calendar" size={28} color={theme.primary} />
          </View>
          <ThemedText themeColor="textSecondary" style={styles.center}>
            {query.data.access === 'ask' ? t('calendar.accessWhy') : t('calendar.accessBlocked')}
          </ThemedText>
          {query.data.access === 'ask' ? (
            <Button title={t('calendar.allow')} onPress={() => void askAccess()} style={styles.button} />
          ) : (
            <Button
              title={t('calendar.openSettings')}
              variant="outline"
              onPress={() => void Linking.openSettings()}
              style={styles.button}
            />
          )}
        </View>
      ) : calendars.length === 0 ? (
        <ThemedText themeColor="textSecondary">{t('calendar.noCalendars')}</ThemedText>
      ) : (
        <>
          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.label}>
            {t('calendar.which')}
          </ThemedText>
          <ScrollView style={styles.list} contentContainerStyle={[styles.listContent, { borderColor: theme.border }]}>
            {calendars.map((calendar, index) => {
              const selected = calendar.id === selectedId;
              return (
                <Pressable
                  key={calendar.id}
                  onPress={() => setPickedId(calendar.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={({ pressed }) => [
                    styles.row,
                    index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                    pressed && { backgroundColor: theme.backgroundElement },
                  ]}
                >
                  <View style={[styles.dot, { backgroundColor: calendar.color ?? theme.primary }]} />
                  <View style={styles.rowText}>
                    <ThemedText numberOfLines={1} style={selected && { color: theme.primary, fontWeight: '700' }}>
                      {calendar.title}
                    </ThemedText>
                    {calendar.local ? (
                      <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                        {t('calendar.localOnly')}
                      </ThemedText>
                    ) : calendar.account && calendar.account !== calendar.title ? (
                      <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                        {calendar.account}
                      </ThemedText>
                    ) : null}
                  </View>
                  {selected ? <IconSymbol name="checkmark" size={18} color={theme.primary} /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
          <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
            {t('calendar.againNote')}
          </ThemedText>
          <Button
            title={t('calendar.add')}
            icon="calendar"
            onPress={add}
            loading={busy}
            disabled={busy || !selectedId || events.length === 0}
          />
        </>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  loading: {
    paddingVertical: 32,
  },
  access: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
  },
  accessIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    textAlign: 'center',
  },
  button: {
    alignSelf: 'stretch',
  },
  label: {
    marginBottom: 8,
  },
  list: {
    maxHeight: 280,
  },
  listContent: {
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    minHeight: 56,
    paddingVertical: 8,
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  rowText: {
    flex: 1,
  },
  note: {
    marginTop: 12,
    marginBottom: 16,
  },
});
