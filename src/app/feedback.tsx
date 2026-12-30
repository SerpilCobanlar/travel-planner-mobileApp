/**
 * Help and feedback (#87), opened from the side menu: a bug report or an idea
 * with an optional screenshot, or an email for those who want an answer.
 */
import { Image } from 'expo-image';
import * as Linking from 'expo-linking';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/Button';
import { showDialog } from '@/components/ui/Dialog';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { Screen } from '@/components/ui/Screen';
import { TextInput } from '@/components/ui/TextInput';
import { SegmentedRow } from '@/components/ui/ToggleRow';
import { usePreferences } from '@/context/PreferencesContext';
import { useTheme } from '@/hooks/use-theme';
import { FEEDBACK_MAX_LENGTH, pickScreenshot, sendFeedback, type FeedbackCategory } from '@/lib/feedback';
import { checkIsOnline } from '@/lib/network';
import { useTranslation } from '@/localization';

const SUPPORT_EMAIL = 'hellotripath@gmail.com';

export default function FeedbackScreen() {
  const theme = useTheme();
  const { t } = useTranslation();
  const { language } = usePreferences();
  const router = useRouter();

  const [category, setCategory] = useState<FeedbackCategory>('bug');
  const [message, setMessage] = useState('');
  const [screenshotUri, setScreenshotUri] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const addScreenshot = async () => {
    Keyboard.dismiss();
    try {
      const uri = await pickScreenshot();
      if (uri) setScreenshotUri(uri);
    } catch (err) {
      console.error('FEEDBACK_SCREENSHOT_ERROR', err);
      showDialog(t('feedback.screenshotErrorTitle'), t('feedback.screenshotError'));
    }
  };

  const send = async () => {
    Keyboard.dismiss();
    setSending(true);
    try {
      await sendFeedback({ category, message, screenshotUri, language });
      // Offline, the message waits on the phone and goes out later.
      const isOnline = await checkIsOnline();
      router.back();
      showDialog(t('feedback.thanksTitle'), t(isOnline ? 'feedback.thanks' : 'feedback.thanksOffline'));
    } catch (err) {
      console.error('FEEDBACK_SEND_ERROR', err);
      showDialog(t('feedback.errorTitle'), t('feedback.error'));
      setSending(false);
    }
  };

  const openEmail = () =>
    Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Tripath')}`).catch(() =>
      // No email app on the phone.
      showDialog(t('feedback.email'), SUPPORT_EMAIL)
    );

  return (
    <Screen scrollable safeArea="bottom">
      <Stack.Screen options={{ title: t('feedback.title') }} />

      <ThemedText themeColor="textSecondary">{t('feedback.intro')}</ThemedText>

      <SegmentedRow<FeedbackCategory>
        options={[
          { value: 'bug', label: t('feedback.bug') },
          { value: 'idea', label: t('feedback.idea') },
        ]}
        value={category}
        onValueChange={setCategory}
      />

      <TextInput
        label={t('feedback.message')}
        placeholder={t(category === 'bug' ? 'feedback.bugPlaceholder' : 'feedback.ideaPlaceholder')}
        value={message}
        onChangeText={setMessage}
        maxLength={FEEDBACK_MAX_LENGTH}
        multiline
        style={styles.message}
      />

      {screenshotUri ? (
        <View style={styles.screenshotRow}>
          <Image
            source={{ uri: screenshotUri }}
            style={[styles.screenshot, { borderColor: theme.border }]}
            contentFit="cover"
            accessibilityLabel={t('feedback.screenshot')}
          />
          <ThemedText type="small" style={styles.screenshotText}>
            {t('feedback.screenshot')}
          </ThemedText>
          <Pressable
            onPress={() => setScreenshotUri(null)}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('feedback.removeScreenshot')}
          >
            <IconSymbol name="xmark.circle" size={26} color={theme.textSecondary} />
          </Pressable>
        </View>
      ) : (
        <Button
          title={t('feedback.addScreenshot')}
          variant="outline"
          icon="photo"
          onPress={() => void addScreenshot()}
        />
      )}

      <ThemedText type="small" themeColor="textSecondary" style={styles.privacy}>
        {t('feedback.privacy')}
      </ThemedText>

      <Button
        title={t('feedback.send')}
        onPress={() => void send()}
        disabled={!message.trim()}
        loading={sending}
      />

      <View style={[styles.separator, { backgroundColor: theme.border }]} />

      <ThemedText type="small" themeColor="textSecondary" style={styles.emailText}>
        {t('feedback.emailText')}
      </ThemedText>
      <Button title={t('feedback.email')} variant="ghost" icon="envelope" onPress={() => void openEmail()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  message: {
    minHeight: 132,
  },
  screenshotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  screenshot: {
    width: 56,
    height: 84,
    borderRadius: 10,
    borderWidth: 1,
  },
  screenshotText: {
    flex: 1,
  },
  privacy: {
    marginVertical: 16,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 24,
  },
  emailText: {
    textAlign: 'center',
    marginBottom: 4,
  },
});
