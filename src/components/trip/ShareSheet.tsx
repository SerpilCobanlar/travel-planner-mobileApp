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
import { forgetPdfFolder, openSavedPdf, savePdf } from '@/lib/pdfDownload';
import { fileNameFor, shareHtml, shareText, type ShareOutline } from '@/lib/tripShare';
import { useTranslation } from '@/localization';

/**
 * Share a trip or a day (#81): as text (WhatsApp and the like) or as a PDF,
 * or save the PDF on the phone (#121). The app list that opens after a
 * share choice is Android's own share menu.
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
  const [busy, setBusy] = useState<'pdf' | 'download' | null>(null);

  const sendText = () => {
    if (!outline) return;
    onClose();
    Share.share({ message: shareText(outline, t) }).catch(() => showDialog(t('auth.error'), t('share.error')));
  };

  // A readable name instead of a random one, for the chat or folder it lands in.
  const makePdf = async (current: ShareOutline) => {
    const { uri } = await Print.printToFileAsync({ html: shareHtml(current, t) });
    const named = new File(Paths.cache, `${fileNameFor(current.title)}.pdf`);
    if (named.exists) named.delete();
    await new File(uri).move(named);
    return named;
  };

  const downloadPdf = async () => {
    if (!outline) return;
    setBusy('download');
    try {
      const pdf = await makePdf(outline);
      const result = await savePdf(pdf, fileNameFor(outline.title), outline.title);
      onClose();
      if (result.saved) {
        const { uri } = result;
        showDialog(
          t('share.savedTitle'),
          t('share.savedText').replace('{name}', result.name).replace('{folder}', result.folder),
          [
            result.picked
              ? { text: t('share.changeFolder'), onPress: () => void forgetPdfFolder() }
              : {
                  text: t('share.open'),
                  onPress: () =>
                    void (uri ? openSavedPdf(uri) : Promise.resolve(false)).then(
                      (opened) => opened || showDialog(t('auth.error'), t('share.openError'))
                    ),
                },
            { text: t('common.done'), style: 'cancel' },
          ]
        );
      }
    } catch (err) {
      console.error('DOWNLOAD_PDF_ERROR', err);
      showDialog(t('auth.error'), t('share.saveError'));
    } finally {
      setBusy(null);
    }
  };

  const sendPdf = async () => {
    if (!outline) return;
    setBusy('pdf');
    try {
      const named = await makePdf(outline);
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
        {option(
          'arrow.down.doc',
          t('share.download'),
          t('share.downloadHint'),
          () => void downloadPdf(),
          busy === 'download'
        )}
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
