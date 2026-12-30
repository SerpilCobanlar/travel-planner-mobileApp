/**
 * Asks before leaving a form with unsaved changes (#136): the back button,
 * the header back arrow and the swipe back all stop at a dialog first.
 * Off while the form is saving, so the screen can close itself afterwards.
 */
import { useNavigation } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { showDialog } from '@/components/ui/Dialog';
import { useTranslation } from '@/localization';

export function useConfirmLeave(hasChanges: boolean, saving: boolean) {
  const navigation = useNavigation();
  const { t } = useTranslation();

  usePreventRemove(hasChanges && !saving, ({ data }) => {
    showDialog(t('common.leaveTitle'), t('common.leaveText'), [
      { text: t('common.keepEditing'), style: 'cancel' },
      { text: t('common.discard'), style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });
}

/** True when the form's values differ from what it started with. */
export function differs(current: unknown, initial: unknown): boolean {
  return JSON.stringify(current) !== JSON.stringify(initial);
}
