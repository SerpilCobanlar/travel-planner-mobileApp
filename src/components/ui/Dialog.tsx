import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { BorderRadius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/localization';

export type DialogButton = {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
};

type DialogRequest = { title: string; message?: string; buttons?: DialogButton[] };

let presenter: ((request: DialogRequest) => void) | null = null;
// Dialogs asked for before the host mounts wait here, so the system alert never shows.
let pending: DialogRequest[] = [];

/**
 * Themed replacement for `Alert.alert` with the same arguments, so dialogs
 * match the app instead of the system style. Rendered by `<DialogHost />`.
 */
export function showDialog(title: string, message?: string, buttons?: DialogButton[]) {
  if (presenter) presenter({ title, message, buttons });
  else pending.push({ title, message, buttons });
}

/** Mount once near the root, inside the theme and preferences providers. */
export function DialogHost() {
  const theme = useTheme();
  const { t } = useTranslation();
  const [queue, setQueue] = useState<DialogRequest[]>(() => pending.splice(0));

  useEffect(() => {
    const present = (request: DialogRequest) => setQueue((prev) => [...prev, request]);
    presenter = present;
    // Anything asked for between the first render and now.
    pending.splice(0).forEach(present);
    return () => {
      presenter = null;
    };
  }, []);

  const current = queue[0];
  const buttons: DialogButton[] = current?.buttons?.length ? current.buttons : [{ text: t('common.ok') }];
  // Tapping outside or the back button acts like the cancel button, if there is one;
  // a dialog with a single button simply closes.
  const dismissButton = buttons.find((b) => b.style === 'cancel') ?? (buttons.length === 1 ? buttons[0] : undefined);

  const press = (button?: DialogButton) => {
    setQueue((prev) => prev.slice(1));
    button?.onPress?.();
  };

  return (
    <Modal
      visible={!!current}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => dismissButton && press(dismissButton)}
    >
      <Pressable style={styles.backdrop} onPress={() => dismissButton && press(dismissButton)}>
        {current && (
          <Pressable style={[styles.card, { backgroundColor: theme.surface }]} accessibilityRole="alert">
            <ThemedText type="subtitle" style={styles.title}>
              {current.title}
            </ThemedText>
            {!!current.message && (
              <ThemedText themeColor="textSecondary" style={styles.message}>
                {current.message}
              </ThemedText>
            )}

            <View style={[styles.buttons, buttons.length > 2 && styles.buttonsStacked]}>
              {buttons.map((button, index) => {
                const isCancel = button.style === 'cancel';
                const isDestructive = button.style === 'destructive';
                const background = isCancel
                  ? theme.backgroundElement
                  : isDestructive
                    ? theme.error
                    : theme.primary;
                return (
                  <Pressable
                    key={`${button.text}-${index}`}
                    onPress={() => press(button)}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.button,
                      buttons.length <= 2 && styles.buttonInline,
                      { backgroundColor: background },
                      pressed && styles.pressed,
                    ]}
                  >
                    <ThemedText type="smallBold" style={{ color: isCancel ? theme.text : isDestructive ? '#fff' : theme.onPrimary }}>
                      {button.text}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
          </Pressable>
        )}
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    borderRadius: BorderRadius.xl,
    padding: 24,
    elevation: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
  },
  title: {
    fontSize: 20,
    marginBottom: 8,
  },
  message: {
    lineHeight: 22,
  },
  buttons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 24,
  },
  buttonsStacked: {
    flexDirection: 'column',
  },
  button: {
    height: 44,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  buttonInline: {
    flex: 1,
  },
  pressed: {
    opacity: 0.8,
  },
});
