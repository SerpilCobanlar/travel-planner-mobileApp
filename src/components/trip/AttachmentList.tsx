import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import React, { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemedText } from '@/components/themed-text';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { showDialog } from '@/components/ui/Dialog';
import { SheetOption, sheetOptionStyles } from '@/components/ui/SheetOption';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { Radii } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  AttachmentError,
  formatFileSize,
  isImage,
  openFileExternally,
  pickDocument,
  pickPhoto,
  type Attachment,
  type LocalFile,
} from '@/lib/attachments';
import { useDeleteAttachment, useSignedUrl, useUploadItemAttachment } from '@/lib/queries/attachments';
import { localAttachmentUri } from '@/lib/offlineFiles';
import { useTranslation, type TranslationKey } from '@/localization';

const ERROR_KEYS: Record<AttachmentError['reason'], TranslationKey> = {
  too_large: 'attachments.tooLarge',
  unsupported: 'attachments.unsupported',
  permission: 'attachments.permission',
  upload_failed: 'attachments.uploadFailed',
  open_failed: 'attachments.openFailed',
};

export function attachmentErrorKey(err: unknown): TranslationKey {
  return err instanceof AttachmentError ? ERROR_KEYS[err.reason] : 'attachments.uploadFailed';
}

/**
 * Asks where the file comes from (files, gallery, camera), then picks it.
 * A bottom sheet like the profile photo's (#136), not a dialog.
 */
function FileSourceSheet({
  visible,
  onClose,
  onPicked,
}: {
  visible: boolean;
  onClose: () => void;
  onPicked: (file: LocalFile) => unknown;
}) {
  const { t } = useTranslation();
  const pick = (picker: () => Promise<LocalFile | null>) => async () => {
    onClose();
    try {
      const file = await picker();
      if (file) await onPicked(file);
    } catch (err) {
      showDialog(t('auth.error'), t(attachmentErrorKey(err)));
    }
  };
  return (
    <BottomSheet visible={visible} title={t('attachments.addTitle')} onClose={onClose}>
      <View style={sheetOptionStyles.list}>
        <SheetOption icon="doc.text" label={t('attachments.fromFiles')} onPress={pick(pickDocument)} />
        <SheetOption icon="photo" label={t('attachments.fromGallery')} onPress={pick(() => pickPhoto('library'))} />
        <SheetOption icon="camera" label={t('attachments.fromCamera')} onPress={pick(() => pickPhoto('camera'))} />
      </View>
    </BottomSheet>
  );
}

/** Full-screen photo with a close button (#75). */
function ImageViewer({ attachment, onClose }: { attachment: Attachment | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  // The copy kept for offline reading (#83) shows without internet.
  const localUri = attachment ? localAttachmentUri(attachment) : null;
  const { data: signed, isError } = useSignedUrl(localUri ? null : attachment?.storage_path);
  const url = localUri ?? signed;
  const { t } = useTranslation();

  return (
    <Modal visible={!!attachment} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.viewer}>
        {url ? (
          <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="contain" />
        ) : isError ? (
          <ThemedText style={styles.viewerText}>{t('attachments.openFailed')}</ThemedText>
        ) : (
          <ActivityIndicator color="#fff" size="large" />
        )}
        <Pressable
          onPress={onClose}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          style={[styles.viewerClose, { top: insets.top + 12 }]}
        >
          <Ionicons name="close" size={28} color="#fff" />
        </Pressable>
        {attachment ? (
          <ThemedText style={[styles.viewerName, { bottom: insets.bottom + 16 }]} numberOfLines={1}>
            {attachment.file_name}
          </ThemedText>
        ) : null}
      </View>
    </Modal>
  );
}

/**
 * Files of one plan (#75). Everyone who can see the plan can open them; with
 * `canEdit` (owner/editor) files can be added and deleted.
 */
export function AttachmentList({
  tripId,
  itemId,
  attachments,
  canEdit = false,
  compact = false,
}: {
  tripId: string;
  itemId: string;
  attachments: Attachment[];
  canEdit?: boolean;
  /** Small chips without the add button, for plan cards. */
  compact?: boolean;
}) {
  const theme = useTheme();
  const { t } = useTranslation();
  const upload = useUploadItemAttachment(tripId, itemId);
  const remove = useDeleteAttachment(tripId);
  const [viewing, setViewing] = useState<Attachment | null>(null);
  const [opening, setOpening] = useState<string | null>(null);

  const open = async (attachment: Attachment) => {
    if (isImage(attachment.mime_type)) {
      setViewing(attachment);
      return;
    }
    setOpening(attachment.id);
    try {
      await openFileExternally(attachment);
    } catch (err) {
      showDialog(t('auth.error'), t(attachmentErrorKey(err)));
    } finally {
      setOpening(null);
    }
  };

  const [choosing, setChoosing] = useState(false);
  const chooseSource = () => setChoosing(true);

  const confirmDelete = (attachment: Attachment) =>
    showDialog(t('attachments.deleteTitle'), t('attachments.deleteMessage').replace('{name}', attachment.file_name), [
      { text: t('trip.cancel'), style: 'cancel' },
      {
        text: t('trip.delete'),
        style: 'destructive',
        onPress: () =>
          remove.mutate(attachment.id, {
            onError: () => showDialog(t('auth.error'), t('attachments.deleteFailed')),
          }),
      },
    ]);

  if (compact && attachments.length === 0) return null;

  return (
    <View style={styles.container}>
      {!compact && attachments.length === 0 && (
        <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
          {t('attachments.empty')}
        </ThemedText>
      )}

      <View style={styles.chips}>
        {attachments.map((attachment) => {
          const image = isImage(attachment.mime_type);
          return (
            <Pressable
              key={attachment.id}
              onPress={() => open(attachment)}
              onLongPress={canEdit ? () => confirmDelete(attachment) : undefined}
              accessibilityRole="button"
              accessibilityLabel={attachment.file_name}
              style={({ pressed }) => [
                styles.chip,
                compact && styles.chipCompact,
                { backgroundColor: theme.backgroundElement, borderColor: theme.border },
                pressed && styles.pressed,
              ]}
            >
              {opening === attachment.id ? (
                <ActivityIndicator size="small" color={theme.primary} />
              ) : (
                <Ionicons
                  name={image ? 'image-outline' : 'document-text-outline'}
                  size={compact ? 14 : 18}
                  color={theme.primary}
                />
              )}
              <View style={styles.chipText}>
                <ThemedText type={compact ? 'small' : 'smallBold'} numberOfLines={1}>
                  {attachment.file_name}
                </ThemedText>
                {!compact && (
                  <ThemedText style={styles.size} themeColor="textSecondary">
                    {formatFileSize(attachment.size_bytes)}
                  </ThemedText>
                )}
              </View>
              {canEdit && !compact && (
                <Pressable
                  onPress={() => confirmDelete(attachment)}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={t('attachments.deleteTitle')}
                >
                  <IconSymbol name="xmark" size={16} color={theme.textSecondary} />
                </Pressable>
              )}
            </Pressable>
          );
        })}
      </View>

      {canEdit && !compact && (
        <Pressable
          onPress={chooseSource}
          disabled={upload.isPending}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.addButton,
            { borderColor: theme.primary },
            (pressed || upload.isPending) && styles.pressed,
          ]}
        >
          {upload.isPending ? (
            <ActivityIndicator size="small" color={theme.primary} />
          ) : (
            <IconSymbol name="plus" size={18} color={theme.primary} />
          )}
          <ThemedText type="smallBold" themeColor="primary">
            {upload.isPending ? t('attachments.uploading') : t('attachments.add')}
          </ThemedText>
        </Pressable>
      )}

      <ImageViewer attachment={viewing} onClose={() => setViewing(null)} />
      <FileSourceSheet visible={choosing} onClose={() => setChoosing(false)} onPicked={(file) => upload.mutateAsync(file)} />
    </View>
  );
}

/**
 * Files picked for a plan that isn't saved yet (#75). They are uploaded right
 * after the plan is created (see new-item).
 */
export function PendingAttachmentList({
  files,
  onChange,
}: {
  files: LocalFile[];
  onChange: (files: LocalFile[]) => void;
}) {
  const theme = useTheme();
  const { t } = useTranslation();

  const [choosing, setChoosing] = useState(false);

  return (
    <View style={styles.container}>
      <View style={styles.chips}>
        {files.map((file, index) => (
          <View
            key={`${file.uri}-${index}`}
            style={[styles.chip, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}
          >
            <Ionicons
              name={isImage(file.mimeType) ? 'image-outline' : 'document-text-outline'}
              size={18}
              color={theme.primary}
            />
            <View style={styles.chipText}>
              <ThemedText type="smallBold" numberOfLines={1}>
                {file.name}
              </ThemedText>
              {file.size ? (
                <ThemedText style={styles.size} themeColor="textSecondary">
                  {formatFileSize(file.size)}
                </ThemedText>
              ) : null}
            </View>
            <Pressable
              onPress={() => onChange(files.filter((_, i) => i !== index))}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={t('attachments.deleteTitle')}
            >
              <IconSymbol name="xmark" size={16} color={theme.textSecondary} />
            </Pressable>
          </View>
        ))}
      </View>

      <Pressable
        onPress={() => setChoosing(true)}
        accessibilityRole="button"
        style={({ pressed }) => [styles.addButton, { borderColor: theme.primary }, pressed && styles.pressed]}
      >
        <IconSymbol name="plus" size={18} color={theme.primary} />
        <ThemedText type="smallBold" themeColor="primary">
          {t('attachments.add')}
        </ThemedText>
      </Pressable>
      <FileSourceSheet visible={choosing} onClose={() => setChoosing(false)} onPicked={(file) => onChange([...files, file])} />
    </View>
  );
}

/** The "Files" heading and list, for the plan form's extra slot. */
export function AttachmentSection({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  return (
    <View style={styles.section}>
      <ThemedText style={styles.sectionTitle}>{t('attachments.title')}</ThemedText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  section: {
    marginTop: 16,
  },
  sectionTitle: {
    marginBottom: 8,
    fontWeight: '600',
  },
  empty: {
    marginBottom: 4,
  },
  chips: {
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radii.control,
    borderWidth: 1,
  },
  chipCompact: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    gap: 6,
  },
  chipText: {
    flex: 1,
  },
  size: {
    fontSize: 12,
    lineHeight: 16,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: Radii.control,
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
  pressed: {
    opacity: 0.6,
  },
  viewer: {
    flex: 1,
    backgroundColor: '#000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewerText: {
    color: '#fff',
  },
  viewerClose: {
    position: 'absolute',
    right: 16,
    backgroundColor: 'rgba(0,0,0,0.4)',
    borderRadius: 20,
    padding: 4,
  },
  viewerName: {
    position: 'absolute',
    left: 16,
    right: 16,
    color: '#fff',
    textAlign: 'center',
  },
});
