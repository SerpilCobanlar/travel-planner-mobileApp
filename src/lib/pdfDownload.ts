/**
 * Saving a shared PDF on the phone (#121).
 *
 * Android 10+: straight into Download/Tripath through MediaStore, like a
 * browser download, via our own native module (modules/tripath-downloads).
 * Nothing to pick and no permission.
 *
 * Older Android: the system folder picker asks once where to save, and the
 * folder is remembered. (The picker can't hand out Download itself, only a
 * folder inside it.) If access to it is lost, the picker opens again.
 *
 * iOS has no Downloads folder, so the share sheet opens with "Save to Files".
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

const FOLDER_KEY = 'pdf_download_folder';
const PDF = 'application/pdf';

type DownloadsModule = {
  isSupported: boolean;
  saveToDownloads(sourceUri: string, fileName: string, mimeType: string): Promise<{ uri: string; name: string }>;
  openFile(uri: string, mimeType: string): Promise<boolean>;
};
// Missing in a build made before the module was added; then the picker is used.
const Downloads = Platform.OS === 'android' ? requireOptionalNativeModule<DownloadsModule>('TripathDownloads') : null;

export type PdfSaveResult =
  | {
      saved: true;
      /** Where it went, e.g. "Download/Tripath". */
      folder: string;
      name: string;
      /** Set for Download/Tripath: the file can be opened from the app. */
      uri: string | null;
      /** A folder the user picked; it can be changed. */
      picked: boolean;
    }
  | { saved: false };

async function pickFolder(): Promise<Directory | null> {
  try {
    const folder = await Directory.pickDirectoryAsync();
    await AsyncStorage.setItem(FOLDER_KEY, folder.uri);
    return folder;
  } catch {
    // Closing the picker rejects; nothing was saved.
    return null;
  }
}

function writeInto(folder: Directory, pdf: File, baseName: string): File {
  // Android adds ".pdf" from the type and "(1)" when the name is taken.
  const target = folder.createFile(baseName, PDF);
  target.write(pdf.bytesSync());
  return target;
}

export async function savePdf(pdf: File, baseName: string, title: string): Promise<PdfSaveResult> {
  if (Platform.OS !== 'android') {
    await Sharing.shareAsync(pdf.uri, { mimeType: PDF, UTI: 'com.adobe.pdf', dialogTitle: title });
    return { saved: false };
  }

  if (Downloads?.isSupported) {
    const saved = await Downloads.saveToDownloads(pdf.uri, `${baseName}.pdf`, PDF);
    return { saved: true, folder: 'Download/Tripath', name: saved.name, uri: saved.uri, picked: false };
  }

  const savedUri = await AsyncStorage.getItem(FOLDER_KEY);
  if (savedUri) {
    try {
      const folder = new Directory(savedUri);
      const file = writeInto(folder, pdf, baseName);
      return { saved: true, folder: folder.name, name: file.name, uri: null, picked: true };
    } catch {
      // Access to the remembered folder is gone; ask for one again.
      await AsyncStorage.removeItem(FOLDER_KEY);
    }
  }

  const folder = await pickFolder();
  if (!folder) return { saved: false };
  const file = writeInto(folder, pdf, baseName);
  return { saved: true, folder: folder.name, name: file.name, uri: null, picked: true };
}

/** Opens a PDF saved in Download/Tripath; false when no app can open it. */
export function openSavedPdf(uri: string): Promise<boolean> {
  return Downloads ? Downloads.openFile(uri, PDF) : Promise.resolve(false);
}

/** Forget the folder, so the next download asks again ("Change folder"). */
export function forgetPdfFolder(): Promise<void> {
  return AsyncStorage.removeItem(FOLDER_KEY);
}
