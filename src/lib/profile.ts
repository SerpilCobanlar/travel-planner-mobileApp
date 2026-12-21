/**
 * Editing your own account (#86): photo, username, email and password.
 *
 * - Photo: one square JPEG at avatars/<user_id>/avatar.jpg (public bucket,
 *   only the owner writes; see the avatars migration). profiles.avatar_url
 *   keeps its URL with `?v=<time>`, so a new photo replaces the cached one.
 * - Username: the same format as sign-up; the unique constraint catches a
 *   name that is taken.
 * - Email: Supabase sends a link to both the old and the new address
 *   (double_confirm_changes); the new address counts once both are opened.
 * - Password: the current one is checked first, then the new one has to
 *   meet the sign-up rules (#84).
 */
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import * as Linking from 'expo-linking';
import { supabase } from '@/lib/supabaseClient';
import { isWeakPasswordError } from '@/lib/validation/password';

const AVATAR_BUCKET = 'avatars';
const AVATAR_SIZE = 512;

export const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;

export class ProfileError extends Error {
  constructor(
    public readonly reason:
      | 'permission'
      | 'upload_failed'
      | 'username_invalid'
      | 'username_taken'
      | 'email_invalid'
      | 'email_same'
      | 'email_taken'
      | 'rate_limit'
      | 'wrong_password'
      | 'weak_password'
      | 'same_password'
      | 'failed'
  ) {
    super(reason);
  }
}

function avatarPath(userId: string) {
  return `${userId}/avatar.jpg`;
}

/** A square photo from the gallery or the camera, cropped by the system. Null when cancelled. */
export async function pickAvatar(source: 'library' | 'camera'): Promise<string | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new ProfileError('permission');
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: 'images',
    allowsEditing: true,
    aspect: [1, 1],
    quality: 1,
  };
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets?.[0]) return null;
  const asset = result.assets[0];

  // Square and small: crop the middle if the editor wasn't used, then 512 px JPEG.
  const context = ImageManipulator.manipulate(asset.uri);
  const side = Math.min(asset.width, asset.height);
  if (asset.width !== asset.height) {
    context.crop({
      originX: Math.round((asset.width - side) / 2),
      originY: Math.round((asset.height - side) / 2),
      width: side,
      height: side,
    });
  }
  context.resize({ width: AVATAR_SIZE, height: AVATAR_SIZE });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  return saved.uri;
}

export async function uploadAvatar(userId: string, localUri: string): Promise<string> {
  const bytes = await new File(localUri).arrayBuffer();
  const { error: uploadError } = await supabase.storage
    .from(AVATAR_BUCKET)
    .upload(avatarPath(userId), bytes, { contentType: 'image/jpeg', upsert: true });
  if (uploadError) {
    console.error('AVATAR_UPLOAD_ERROR', uploadError);
    throw new ProfileError('upload_failed');
  }
  const { publicUrl } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(avatarPath(userId)).data;
  const url = `${publicUrl}?v=${Date.now()}`;
  const { error } = await supabase.from('profiles').update({ avatar_url: url }).eq('id', userId);
  if (error) {
    console.error('AVATAR_SAVE_ERROR', error);
    throw new ProfileError('upload_failed');
  }
  return url;
}

/** Removes the photo; also called before the account is deleted. */
export async function removeAvatar(userId: string): Promise<void> {
  const { error } = await supabase.from('profiles').update({ avatar_url: null }).eq('id', userId);
  if (error) throw new ProfileError('failed');
  const { error: removeError } = await supabase.storage.from(AVATAR_BUCKET).remove([avatarPath(userId)]);
  if (removeError) console.warn('AVATAR_REMOVE_ERROR', removeError);
}

export async function updateUsername(userId: string, value: string): Promise<string> {
  const username = value.trim().toLowerCase();
  if (!USERNAME_PATTERN.test(username)) throw new ProfileError('username_invalid');
  const { error } = await supabase.from('profiles').update({ username }).eq('id', userId);
  if (error) {
    if (error.code === '23505') throw new ProfileError('username_taken');
    console.error('USERNAME_UPDATE_ERROR', error);
    throw new ProfileError('failed');
  }
  return username;
}

export async function changeEmail(currentEmail: string | undefined, value: string): Promise<void> {
  const email = value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ProfileError('email_invalid');
  if (email === currentEmail?.toLowerCase()) throw new ProfileError('email_same');
  const { error } = await supabase.auth.updateUser(
    { email },
    // The links open the profile, which then shows the new address.
    { emailRedirectTo: Linking.createURL('/profile', { queryParams: { email: 'changed' } }) }
  );
  if (error) {
    const text = `${error.code ?? ''} ${error.message}`.toLowerCase();
    if (text.includes('email_exists') || text.includes('already')) throw new ProfileError('email_taken');
    if (text.includes('rate') || error.status === 429) throw new ProfileError('rate_limit');
    if (text.includes('invalid')) throw new ProfileError('email_invalid');
    console.error('EMAIL_CHANGE_ERROR', error);
    throw new ProfileError('failed');
  }
}

/** Cancels a started email change (the links stop working). */
export async function cancelEmailChange(currentEmail: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ email: currentEmail });
  if (error) throw new ProfileError('failed');
}

export async function changePassword(email: string, current: string, next: string): Promise<void> {
  const { error: signInError } = await supabase.auth.signInWithPassword({ email, password: current });
  if (signInError) {
    if ((signInError.status ?? 0) === 429) throw new ProfileError('rate_limit');
    throw new ProfileError('wrong_password');
  }
  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) {
    if (isWeakPasswordError(error)) throw new ProfileError('weak_password');
    if (error.message.toLowerCase().includes('different')) throw new ProfileError('same_password');
    console.error('PASSWORD_CHANGE_ERROR', error);
    throw new ProfileError('failed');
  }
}
