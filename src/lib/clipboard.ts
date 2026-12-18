/**
 * Copying text. Android 13+ shows its own "copied" preview, so the app shows
 * its toast only where the system shows nothing (one message, not two).
 */
import * as Clipboard from 'expo-clipboard';
import { Platform } from 'react-native';

export const systemShowsCopy = Platform.OS === 'android' && Number(Platform.Version) >= 33;

export function copyText(value: string): Promise<boolean> {
  return Clipboard.setStringAsync(value);
}
