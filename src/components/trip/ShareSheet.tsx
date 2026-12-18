import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { ActivityIndicator, Pressable, Share, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { showDialog } from '@/components/ui/Dialog';
import { IconSymbol, type IconSymbolName } from '@/components/ui/IconSymbol';
import { useTheme } from '@/hooks/use-theme';
import { fileNameFor, shareHtml, shareText, type ShareOutline } from '@/lib/tripShare';
import { useTranslation } from '@/localization';

/**
 * Share a trip or a day (#81): as text (WhatsApp and the like) or as a PDF.
 * The app list that opens after a choice is Android's own share menu.
 */
export function ShareSheet({
  visible,
  onClose,
  outline,
  hint,
}: {
  visible: boolean;
  onClose: () => void;
  /** Built when the sheet opens; null while the data is loading. */
  outline: ShareOutline | null;
  hint: string;
}) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [busy, setBusy] = useState<'pdf' | null>(null);

  const sendText = () => {
    if (!outline) return;
    onClose();
    Share.share({ message: shareText(outline, t) }).catch(() => showDialog(t('auth.error'), t('share.error')));
  };

  const sendPdf = async () => {
    if (!outline) return;
    setBusy('pdf');
    try {
      const { uri } = await Print.printToFileAsync({ html: shareHtml(outline, t) });
      // A readable name instead of a random one, for the chat it lands in.
      const named = new File(Paths.cache, `${fileNameFor(outline.title)}.pdf`);
      if (named.exists) named.delete();
      await new File(uri).move(named);
      onClose();
      await Sharing.shareAsync(named.uri, { mimeType: 'application/pdf', dialogTitle: outline.title });
    } catch (err) {
      console.error('SHARE_PDF_ERROR', err);
      showDialog(t('auth.error'), t('share.error'));
    } finally {
      setBusy(null);
    }
  };

  const option = (icon: IconSymbolName, title: string, text: string, onPress: () => void, loading = false) => (
    <Pressable
      onPress={onPress}
      disabled={!outline || busy !== null}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.option,
        { borderColor: theme.border },
        pressed && { backgroundColor: theme.backgroundElement },
      ]}
    >
      <View style={[styles.optionIcon, { backgroundColor: theme.primarySoft }]}>
        {loading ? (
          <ActivityIndicator size="small" color={theme.primary} />
        ) : (
          <IconSymbol name={icon} size={22} color={theme.primary} />
        )}
      </View>
      <View style={styles.optionText}>
        <ThemedText type="smallBold">{title}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {text}
        </ThemedText>
      </View>
      <IconSymbol name="chevron.right" size={18} color={theme.textSecondary} />
    </Pressable>
  );

  return (
    <BottomSheet visible={visible} title={t('share.title')} hint={hint} onClose={onClose}>
      <View style={styles.options}>
        {option('share', t('share.asText'), t('share.asTextHint'), sendText)}
        {option('doc.text', t('share.asPdf'), t('share.asPdfHint'), () => void sendPdf(), busy === 'pdf')}
      </View>
      <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
        {t('share.privacyNote')}
      </ThemedText>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  options: {
    gap: 10,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    minHeight: 64,
    borderWidth: 1,
    borderRadius: 14,
  },
  optionIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionText: {
    flex: 1,
    gap: 2,
  },
  note: {
    marginTop: 12,
  },
});
