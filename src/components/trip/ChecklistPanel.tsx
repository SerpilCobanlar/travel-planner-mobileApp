/**
 * The trip's list tab (#79): packing and to-dos, shared by the trip.
 *
 * - Tap an item to tick it; ticked items sink to the bottom of their section.
 * - Shared items can be claimed ("I'll take it"); personal items (lock) are
 *   seen only by their owner. Viewers can keep personal items only.
 * - Long press to edit or delete. Empty list: start from a template.
 * Live updates come through the trip's realtime channel (#69).
 */
import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard, Pressable, ScrollView, StyleSheet, TextInput as RNTextInput, TouchableOpacity, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { showDialog } from '@/components/ui/Dialog';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { IconSymbol, type IconSymbolName } from '@/components/ui/IconSymbol';
import { SheetOption, sheetOptionStyles } from '@/components/ui/SheetOption';
import { KeyboardFill } from '@/components/ui/KeyboardFill';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation, type TranslationKey } from '@/localization';
import {
  CHECKLIST_TEMPLATE_ORDER,
  templateItems,
  type ChecklistKind,
  type ChecklistTemplateKey,
} from '@/constants/checklistTemplates';
import {
  CHECKLIST_TEXT_MAX,
  sortChecklist,
  useAddChecklistItems,
  useChecklist,
  useDeleteChecklistItem,
  useUpdateChecklistItem,
  type ChecklistItem,
} from '@/lib/queries/checklist';
import { useTripMembers } from '@/lib/queries/members';
import { NoRowsAffectedError } from '@/lib/queries/trips';
import { useIsOnline } from '@/lib/network';

const SECTIONS: ChecklistKind[] = ['packing', 'todo'];

const TEMPLATE_ICONS: Record<ChecklistTemplateKey, IconSymbolName> = {
  abroad: 'globe',
  city: 'map',
  beach: 'weather.clear',
  camping: 'mappin',
  winter: 'weather.snow',
};

interface ChecklistPanelProps {
  tripId: string;
  /** Owner or editor: may change shared items. */
  canEdit: boolean;
  userId: string | undefined;
}

export function ChecklistPanel({ tripId, canEdit, userId }: ChecklistPanelProps) {
  const theme = useTheme();
  const { t, language } = useTranslation();
  const [onlyMine, setOnlyMine] = useState(false);
  const [drafts, setDrafts] = useState<Record<ChecklistKind, string>>({ packing: '', todo: '' });
  // Viewers can only keep personal items, so their new items are always personal.
  const [privateNew, setPrivateNew] = useState<Record<ChecklistKind, boolean>>({ packing: false, todo: false });
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);

  const query = useChecklist(tripId);
  const membersQuery = useTripMembers(tripId);
  const usernames = new Map((membersQuery.data ?? []).map((m) => [m.userId, m.username]));
  const update = useUpdateChecklistItem(tripId);
  const add = useAddChecklistItems(tripId);
  const remove = useDeleteChecklistItem(tripId);

  const items = query.data ?? [];
  const visible = onlyMine ? items.filter((i) => i.is_private || i.assigned_to === userId) : items;

  const showError = (err: Error, fallback: TranslationKey) =>
    showDialog(t('auth.error'), err instanceof NoRowsAffectedError ? t('common.noPermission') : t(fallback));

  // Offline (#83) the list is read-only; canEdit is already off then, and this
  // covers personal items too.
  const online = useIsOnline();
  const canChange = (item: ChecklistItem) => online && (item.is_private ? item.created_by === userId : canEdit);

  // While an item is being edited, touching another row only ends the edit.
  const endEditFirst = () => {
    if (!editing) return false;
    Keyboard.dismiss();
    setEditing(null);
    return true;
  };

  const toggle = (item: ChecklistItem) => {
    if (endEditFirst() || !canChange(item)) return;
    update.mutate({ id: item.id, values: { is_done: !item.is_done } }, { onError: (e) => showError(e, 'checklist.saveError') });
  };

  const claim = (item: ChecklistItem) => {
    if (endEditFirst()) return;
    const mine = item.assigned_to === userId;
    update.mutate(
      { id: item.id, values: { assigned_to: mine ? null : (userId ?? null) } },
      { onError: (e) => showError(e, 'checklist.saveError') }
    );
  };

  const submit = (kind: ChecklistKind) => {
    const text = drafts[kind].trim();
    if (!text) return;
    Keyboard.dismiss();
    setDrafts((d) => ({ ...d, [kind]: '' }));
    add.mutate(
      [{ kind, text, isPrivate: !canEdit || privateNew[kind] }],
      { onError: (e) => showError(e, 'checklist.saveError') }
    );
  };

  const cancelEdit = () => {
    Keyboard.dismiss();
    setEditing(null);
  };

  // The back button cancels an edit instead of leaving the trip. While the
  // keyboard is up, Android uses the first back press to close it, so closing
  // the keyboard (back, or a tap outside) cancels the edit too: one press is
  // enough. Only after the keyboard has shown, so the menu closing doesn't count.
  const isEditing = editing !== null;
  useEffect(() => {
    if (!isEditing) return;
    let keyboardShown = false;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      setEditing(null);
      return true;
    });
    const shown = Keyboard.addListener('keyboardDidShow', () => {
      keyboardShown = true;
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () => {
      if (keyboardShown) setEditing(null);
    });
    return () => {
      back.remove();
      shown.remove();
      hidden.remove();
    };
  }, [isEditing]);

  // Focus once the menu dialog has closed; autoFocus fires while it is still
  // on screen and the keyboard doesn't open.
  const editInput = useRef<RNTextInput>(null);
  const editingId = editing?.id;
  useEffect(() => {
    if (!editingId) return;
    const timer = setTimeout(() => editInput.current?.focus(), 300);
    return () => clearTimeout(timer);
  }, [editingId]);

  const saveEdit = () => {
    if (!editing) return;
    const text = editing.text.trim();
    Keyboard.dismiss();
    setEditing(null);
    const item = items.find((i) => i.id === editing.id);
    if (!item || !text || text === item.text) return;
    update.mutate({ id: item.id, values: { text } }, { onError: (e) => showError(e, 'checklist.saveError') });
  };

  const openMenu = (item: ChecklistItem) => {
    if (endEditFirst() || !canChange(item)) return;
    showDialog(item.text, undefined, [
      { text: t('item.edit'), onPress: () => setEditing({ id: item.id, text: item.text }) },
      {
        text: t('item.delete'),
        style: 'destructive',
        onPress: () => remove.mutate(item.id, { onError: (e) => showError(e, 'checklist.deleteError') }),
      },
      { text: t('item.cancel'), style: 'cancel' },
    ]);
  };

  const addTemplate = (key: ChecklistTemplateKey) => {
    const existing = new Set(items.map((i) => i.text.trim().toLocaleLowerCase(language)));
    const rows = templateItems(key, language)
      .filter((row) => !existing.has(row.text.toLocaleLowerCase(language)))
      .map((row) => ({ ...row, isPrivate: false }));
    if (rows.length === 0) {
      showDialog(t(`checklist.templates.${key}` as TranslationKey), t('checklist.templateAlreadyAdded'));
      return;
    }
    add.mutate(rows, { onError: (e) => showError(e, 'checklist.saveError') });
  };

  // A bottom sheet like the other choices (#136), not a dialog of buttons.
  const [choosingTemplate, setChoosingTemplate] = useState(false);
  const chooseTemplate = () => setChoosingTemplate(true);

  const renderItem = (item: ChecklistItem) => {
    const changeable = canChange(item);
    const assignee = item.assigned_to ? (usernames.get(item.assigned_to) ?? t('ideas.formerMemberShort')) : null;
    const mine = item.assigned_to !== null && item.assigned_to === userId;

    if (editing?.id === item.id) {
      return (
        <View key={item.id} style={[styles.row, { borderBottomColor: theme.border }]}>
          <RNTextInput
            ref={editInput}
            value={editing.text}
            onChangeText={(text) => setEditing({ id: item.id, text })}
            onSubmitEditing={saveEdit}
            returnKeyType="done"
            maxLength={CHECKLIST_TEXT_MAX}
            style={[styles.editInput, { color: theme.text, borderColor: theme.primary }]}
          />
          <Pressable
            onPress={cancelEdit}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('item.cancel')}
            style={[styles.editButton, { backgroundColor: theme.backgroundElement }]}
          >
            <IconSymbol name="xmark" size={18} color={theme.text} />
          </Pressable>
          <Pressable
            onPress={saveEdit}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('checklist.save')}
            style={[styles.editButton, { backgroundColor: theme.primary }]}
          >
            <IconSymbol name="checkmark" size={18} color={theme.onPrimary} />
          </Pressable>
        </View>
      );
    }

    return (
      <Pressable
        key={item.id}
        onPress={() => toggle(item)}
        onLongPress={() => openMenu(item)}
        delayLongPress={300}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: item.is_done, disabled: !changeable }}
        style={({ pressed }) => [styles.row, { borderBottomColor: theme.border }, pressed && changeable && styles.pressed]}
      >
        <View
          style={[
            styles.checkbox,
            {
              borderColor: item.is_done ? theme.secondary : theme.textSecondary,
              backgroundColor: item.is_done ? theme.secondary : 'transparent',
            },
          ]}
        >
          {item.is_done && <IconSymbol name="checkmark" size={14} color="#FFFFFF" />}
        </View>
        <View style={styles.rowText}>
          <ThemedText
            style={[styles.itemText, item.is_done && styles.doneText]}
            themeColor={item.is_done ? 'textSecondary' : undefined}
          >
            {item.text}
          </ThemedText>
          {item.is_private ? (
            <View style={styles.meta}>
              <IconSymbol name="lock" size={12} color={theme.textSecondary} />
              <ThemedText type="small" themeColor="textSecondary">
                {t('checklist.personal')}
              </ThemedText>
            </View>
          ) : assignee && !canEdit ? (
            <ThemedText type="small" themeColor="textSecondary">
              {t(`checklist.takenBy.${item.kind}` as TranslationKey).replace('{username}', assignee)}
            </ThemedText>
          ) : null}
        </View>
        {!item.is_private && canEdit && (
          <TouchableOpacity
            onPress={() => (assignee && !mine ? undefined : claim(item))}
            disabled={!!assignee && !mine}
            accessibilityRole="button"
            style={[
              styles.claim,
              { backgroundColor: mine ? theme.primary : assignee ? theme.backgroundElement : theme.primarySoft },
            ]}
          >
            <ThemedText
              type="small"
              style={[styles.claimText, { color: mine ? theme.onPrimary : assignee ? theme.textSecondary : theme.primary }]}
              numberOfLines={1}
            >
              {mine ? t('checklist.mine') : assignee ? `@${assignee}` : t(`checklist.claim.${item.kind}` as TranslationKey)}
            </ThemedText>
          </TouchableOpacity>
        )}
      </Pressable>
    );
  };

  const renderSection = (kind: ChecklistKind) => {
    const sectionItems = sortChecklist(visible.filter((i) => i.kind === kind));
    const done = sectionItems.filter((i) => i.is_done).length;
    const isPrivate = !canEdit || privateNew[kind];
    return (
      <View key={kind} style={styles.section}>
        <View style={styles.sectionHeader}>
          <ThemedText type="subtitle">{t(`checklist.sections.${kind}` as TranslationKey)}</ThemedText>
          {sectionItems.length > 0 && (
            <ThemedText type="small" themeColor="textSecondary">
              {done}/{sectionItems.length}
            </ThemedText>
          )}
        </View>

        {sectionItems.map(renderItem)}

        {online && (
          <View style={[styles.addRow, { borderColor: theme.border, backgroundColor: theme.surface }]}>
            <Pressable
              onPress={() => canEdit && setPrivateNew((p) => ({ ...p, [kind]: !p[kind] }))}
              disabled={!canEdit}
              hitSlop={8}
              accessibilityRole="switch"
              accessibilityState={{ checked: isPrivate, disabled: !canEdit }}
              accessibilityLabel={t('checklist.personal')}
            >
              <IconSymbol name="lock" size={18} color={isPrivate ? theme.primary : theme.textSecondary} filled={isPrivate} />
            </Pressable>
            <RNTextInput
              value={drafts[kind]}
              onChangeText={(text) => setDrafts((d) => ({ ...d, [kind]: text }))}
              onSubmitEditing={() => submit(kind)}
              placeholder={t(`checklist.addPlaceholder.${kind}` as TranslationKey)}
              placeholderTextColor={theme.textSecondary}
              maxLength={CHECKLIST_TEXT_MAX}
              returnKeyType="done"
              style={[styles.addInput, { color: theme.text }]}
            />
            <Pressable
              onPress={() => submit(kind)}
              disabled={!drafts[kind].trim()}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('checklist.add')}
            >
              <IconSymbol name="plus" size={22} color={drafts[kind].trim() ? theme.primary : theme.textSecondary} />
            </Pressable>
          </View>
        )}
        {online && isPrivate && (
          <ThemedText type="small" themeColor="textSecondary" style={styles.privateHint}>
            {canEdit ? t('checklist.privateOn') : t('checklist.viewerHint')}
          </ThemedText>
        )}
      </View>
    );
  };

  // The add row of the last list sits low on the screen; keep it above the keyboard.
  return (
    <KeyboardFill>
    <ScrollView
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {items.length === 0 && !query.isPending && canEdit ? (
        <View style={[styles.templates, { backgroundColor: theme.primarySoft }]}>
          <ThemedText type="subtitle">{t('checklist.emptyTitle')}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {t('checklist.emptyText')}
          </ThemedText>
          <View style={styles.templateButtons}>
            {CHECKLIST_TEMPLATE_ORDER.map((key) => (
              <TouchableOpacity
                key={key}
                onPress={() => addTemplate(key)}
                style={[styles.templateButton, { backgroundColor: theme.surface, borderColor: theme.border }]}
              >
                <ThemedText style={styles.templateText}>{t(`checklist.templates.${key}` as TranslationKey)}</ThemedText>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      ) : (
        <View style={styles.toolbar}>
          <TouchableOpacity
            onPress={() => setOnlyMine((v) => !v)}
            accessibilityRole="switch"
            accessibilityState={{ checked: onlyMine }}
            style={[
              styles.chip,
              {
                backgroundColor: onlyMine ? theme.primary : theme.backgroundElement,
                borderColor: onlyMine ? theme.primary : theme.border,
              },
            ]}
          >
            <IconSymbol name="person.fill" size={14} color={onlyMine ? theme.onPrimary : theme.text} />
            <ThemedText style={[styles.chipText, { color: onlyMine ? theme.onPrimary : theme.text }]}>
              {t('ideas.onlyMine')}
            </ThemedText>
          </TouchableOpacity>
          {canEdit && (
            <TouchableOpacity onPress={chooseTemplate} hitSlop={8}>
              <ThemedText style={[styles.link, { color: theme.primary }]}>{t('checklist.addTemplate')}</ThemedText>
            </TouchableOpacity>
          )}
        </View>
      )}

      {SECTIONS.map(renderSection)}

      <BottomSheet
        visible={choosingTemplate}
        title={t('checklist.addTemplate')}
        hint={t('checklist.addTemplateText')}
        onClose={() => setChoosingTemplate(false)}
      >
        <View style={sheetOptionStyles.list}>
          {CHECKLIST_TEMPLATE_ORDER.map((key) => (
            <SheetOption
              key={key}
              icon={TEMPLATE_ICONS[key]}
              label={t(`checklist.templates.${key}` as TranslationKey)}
              onPress={() => {
                setChoosingTemplate(false);
                addTemplate(key);
              }}
            />
          ))}
        </View>
      </BottomSheet>
    </ScrollView>
    </KeyboardFill>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    paddingBottom: 120,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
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
  link: {
    fontSize: 14,
    fontWeight: '700',
  },
  templates: {
    padding: 16,
    borderRadius: 16,
    gap: 6,
    marginBottom: 8,
  },
  templateButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  templateButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  templateText: {
    fontSize: 14,
    fontWeight: '600',
  },
  section: {
    marginTop: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  pressed: {
    opacity: 0.6,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  itemText: {
    fontSize: 15,
  },
  doneText: {
    textDecorationLine: 'line-through',
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  claim: {
    maxWidth: 130,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  claimText: {
    fontWeight: '700',
  },
  editInput: {
    flex: 1,
    fontSize: 15,
    borderBottomWidth: 2,
    paddingVertical: 4,
  },
  editButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  addInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 10,
  },
  privateHint: {
    marginTop: 4,
  },
});
