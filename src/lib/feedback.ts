/**
 * In-app feedback (#87): a message, bug or idea, with an optional screenshot,
 * sent to Sentry User Feedback. Sentry adds the phone model, OS and app
 * version; a bug is also linked to the last error seen in this session.
 *
 * The message goes out through the native SDK, which keeps it on the phone and
 * tries again later when there is no connection.
 */
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { maskEmails, recentErrorId, Sentry, sentryEnabled } from '@/lib/sentry';

export type FeedbackCategory = 'bug' | 'idea';

/** Sentry cuts feedback messages at 4096 characters. */
export const FEEDBACK_MAX_LENGTH = 2000;
/** Wide enough to read the text on a phone screenshot. */
const MAX_SCREENSHOT_WIDTH = 1080;

/** One image from the gallery, as a small JPEG. Null when cancelled. */
export async function pickScreenshot(): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', quality: 1 });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;
  const context = ImageManipulator.manipulate(asset.uri);
  if (asset.width > MAX_SCREENSHOT_WIDTH) context.resize({ width: MAX_SCREENSHOT_WIDTH, height: null });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  return saved.uri;
}

/** Throws when Sentry is off (no DSN) or the screenshot can't be read. */
export async function sendFeedback(params: {
  category: FeedbackCategory;
  message: string;
  screenshotUri: string | null;
  language: string;
}): Promise<void> {
  if (!sentryEnabled) throw new Error('SentryDisabled');
  const { category, message, screenshotUri, language } = params;
  const attachments = screenshotUri
    ? [
        {
          filename: 'screenshot.jpg',
          data: new Uint8Array(await new File(screenshotUri).arrayBuffer()),
          contentType: 'image/jpeg',
        },
      ]
    : undefined;

  Sentry.captureFeedback(
    {
      // beforeSend doesn't run for feedback, so the message is masked here.
      message: maskEmails(message.trim()),
      source: 'app',
      associatedEventId: category === 'bug' ? recentErrorId() : undefined,
      tags: { 'feedback.category': category, 'feedback.language': language },
    },
    { attachments }
  );
}
