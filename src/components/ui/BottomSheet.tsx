import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/localization';

/**
 * The app's one bottom sheet: dimmed backdrop, rounded top, grabber and a
 * title. The calendar, the time picker and the pick-from-a-list sheets all
 * use it, so they look and behave the same (no system pickers anywhere).
 * Tapping outside or the back button closes it.
 */
export function BottomSheet({
  visible,
  title,
  hint,
  onClose,
  children,
  contentStyle,
}: {
  visible: boolean;
  title: string;
  hint?: string;
  onClose: () => void;
  children: ReactNode;
  /** E.g. no side padding for full-width list rows. */
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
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
        <View style={[styles.content, contentStyle]}>{children}</View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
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
