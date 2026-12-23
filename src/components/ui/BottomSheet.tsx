import { useEffect, type ReactNode } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/localization';

/**
 * The app's one bottom sheet: dimmed backdrop, rounded top, grabber and a
 * title. The calendar, the time picker and the pick-from-a-list sheets all
 * use it, so they look and behave the same (no system pickers anywhere).
 * Tapping outside or the back button closes it.
 *
 * It rises above the keyboard, so a field in it is never hidden (#86).
 */
export function BottomSheet({
  visible,
  title,
  hint,
  onClose,
  children,
  contentStyle,
  scrollable = false,
}: {
  visible: boolean;
  title: string;
  hint?: string;
  onClose: () => void;
  children: ReactNode;
  /** E.g. no side padding for full-width list rows. */
  contentStyle?: StyleProp<ViewStyle>;
  /** Scroll the content when it doesn't fit, e.g. a form with the keyboard open. */
  scrollable?: boolean;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();

  // Let go of the field behind the sheet, or Android brings the keyboard back
  // over the form when the sheet closes (#128).
  useEffect(() => {
    if (visible) Keyboard.dismiss();
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      {/* The Modal is its own window, so the screen's keyboard handling doesn't reach it. */}
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('common.close')} />
        <View style={[styles.sheet, { backgroundColor: theme.background, paddingBottom: insets.bottom + 16 }]}>
          <View style={[styles.grabber, { backgroundColor: theme.border }]} />
          <View style={styles.header}>
            <ThemedText type="subtitle" style={styles.title}>
              {title}
            </ThemedText>
            {hint ? (
              <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
                {hint}
              </ThemedText>
            ) : null}
          </View>
          {scrollable ? (
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={[styles.content, contentStyle]}
              keyboardShouldPersistTaps="handled"
            >
              {children}
            </ScrollView>
          ) : (
            <View style={[styles.content, contentStyle]}>{children}</View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  scroll: {
    flexShrink: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  sheet: {
    maxHeight: '85%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 8,
  },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    marginBottom: 12,
  },
  header: {
    paddingHorizontal: 20,
  },
  title: {
    fontSize: 20,
    lineHeight: 26,
  },
  hint: {
    marginTop: 2,
  },
  content: {
    paddingHorizontal: 20,
    flexShrink: 1,
  },
});
