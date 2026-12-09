/**
 * The trip's idea pool (#73): plans without a day, newest first. Filter by
 * category or to your own ideas, add one, edit it, or put it on a day.
 * Private ideas come from the database only for their author (RLS).
 */
import React, { useState } from 'react';
import { FlatList, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import TripItemCard from '@/components/TripItemCard';
import { DayPickerModal } from '@/components/DayPickerModal';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/Button';
import { showDialog } from '@/components/ui/Dialog';
import { CategoryIconView, IconSymbol } from '@/components/ui/IconSymbol';
import { CATEGORIES, CATEGORY_ORDER, categoryForType, type CategoryKey } from '@/constants/categories';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation, type TranslationKey } from '@/localization';
import { useAddIdeaToDay } from '@/lib/queries/ideas';
import { useTripMembers } from '@/lib/queries/members';
import { NoRowsAffectedError, useDeleteTripItem, type TripDay, type TripItem } from '@/lib/queries/trips';

interface IdeasPanelProps {
  tripId: string;
  ideas: TripItem[];
  days: TripDay[];
  canEdit: boolean;
  userId: string | undefined;
}

export function IdeasPanel({ tripId, ideas, days, canEdit, userId }: IdeasPanelProps) {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const [category, setCategory] = useState<CategoryKey | null>(null);
  const [onlyMine, setOnlyMine] = useState(false);
  const [placing, setPlacing] = useState<TripItem | null>(null);

  const membersQuery = useTripMembers(tripId);
  const usernames = new Map((membersQuery.data ?? []).map((m) => [m.userId, m.username]));
  const addToDay = useAddIdeaToDay(tripId);
  const deleteItem = useDeleteTripItem(tripId);

  const visible = [...ideas]
    .filter((i) => (category ? categoryForType(i.type).key === category : true))
    .filter((i) => (onlyMine ? i.created_by === userId : true))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  // Only categories that have ideas, so the chips stay short.
  const usedCategories = CATEGORY_ORDER.filter((key) => ideas.some((i) => categoryForType(i.type).key === key));

  const showError = (err: Error, fallback: TranslationKey) =>
    showDialog(t('auth.error'), err instanceof NoRowsAffectedError ? t('common.noPermission') : t(fallback));

  const placeOnDay = (day: TripDay) => {
    const idea = placing;
    setPlacing(null);
    if (!idea) return;
    addToDay.add(idea, day.id, { onError: (err) => showError(err, 'ideas.moveError') });
  };

  // A day's plans are shared, so a private idea asks first.
  const startPlacing = (idea: TripItem) => {
    if (!idea.is_private) {
      setPlacing(idea);
      return;
    }
    showDialog(t('ideas.makeSharedTitle'), t('ideas.makeSharedText'), [
      { text: t('item.cancel'), style: 'cancel' },
      { text: t('ideas.continue'), onPress: () => setPlacing(idea) },
    ]);
  };

  const chip = (selected: boolean, color: string) => [
    styles.chip,
    { backgroundColor: selected ? color : theme.backgroundElement, borderColor: selected ? color : theme.border },
  ];

  const header = ideas.length > 0 && (
    <View style={styles.filters}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        <TouchableOpacity
          style={chip(category === null, theme.primary)}
          onPress={() => setCategory(null)}
          accessibilityRole="button"
          accessibilityState={{ selected: category === null }}
        >
          <ThemedText style={[styles.chipText, { color: category === null ? theme.onPrimary : theme.text }]}>
            {t('ideas.all')}
          </ThemedText>
        </TouchableOpacity>
        {usedCategories.map((key) => {
          const selected = category === key;
          const item = CATEGORIES[key];
          return (
            <TouchableOpacity
              key={key}
              style={chip(selected, item.color)}
              onPress={() => setCategory(selected ? null : key)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
            >
              <CategoryIconView icon={item.icon} size={14} color={selected ? '#FFFFFF' : item.color} filled={selected} />
              <ThemedText style={[styles.chipText, { color: selected ? '#FFFFFF' : theme.text }]}>
                {t(`item.categories.${key}` as TranslationKey)}
              </ThemedText>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
      <TouchableOpacity
        style={[styles.mineToggle, chip(onlyMine, theme.primary)]}
        onPress={() => setOnlyMine((v) => !v)}
        accessibilityRole="switch"
        accessibilityState={{ checked: onlyMine }}
      >
        <IconSymbol name="person.fill" size={14} color={onlyMine ? theme.onPrimary : theme.text} />
        <ThemedText style={[styles.chipText, { color: onlyMine ? theme.onPrimary : theme.text }]}>
          {t('ideas.onlyMine')}
        </ThemedText>
      </TouchableOpacity>
    </View>
  );

  const empty = (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: theme.primarySoft }]}>
        <IconSymbol name="lightbulb" size={32} color={theme.primary} filled />
      </View>
      <ThemedText type="subtitle" style={styles.emptyTitle}>
        {ideas.length === 0 ? t('ideas.emptyTitle') : t('ideas.noMatch')}
      </ThemedText>
      {ideas.length === 0 ? (
        <ThemedText themeColor="textSecondary" style={styles.emptyText}>
          {t('ideas.emptyText')}
        </ThemedText>
      ) : null}
    </View>
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={visible}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={header || null}
        ListEmptyComponent={empty}
        renderItem={({ item }) => (
          <TripItemCard
            item={item}
            canEdit={canEdit}
            // Rows from before #73 have no author; show nothing for them.
            author={item.created_by ? (usernames.get(item.created_by) ?? null) : undefined}
            onEdit={(i) => router.push(`/trips/${tripId}/ideas/${i.id}/edit`)}
            onDelete={(i) => deleteItem.mutate(i.id, { onError: (err) => showError(err, 'item.deleteError') })}
            onMove={days.length > 0 ? startPlacing : undefined}
            moveLabel={t('ideas.addToDay')}
            moveIcon="plus"
          />
        )}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      />

      {canEdit && (
        <View style={[styles.addBar, { backgroundColor: theme.background, borderTopColor: theme.border }]}>
          <Button title={t('ideas.add')} onPress={() => router.push(`/trips/${tripId}/ideas/new`)} />
        </View>
      )}

      <DayPickerModal
        visible={placing !== null}
        title={t('ideas.addToDay')}
        days={days}
        onSelect={placeOnDay}
        onClose={() => setPlacing(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  listContent: {
    padding: 16,
    paddingBottom: 100,
  },
  filters: {
    gap: 8,
    marginBottom: 12,
  },
  chipRow: {
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  mineToggle: {
    alignSelf: 'flex-start',
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    textAlign: 'center',
    marginBottom: 8,
  },
  emptyText: {
    textAlign: 'center',
  },
  addBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: 16,
    borderTopWidth: 1,
  },
});
