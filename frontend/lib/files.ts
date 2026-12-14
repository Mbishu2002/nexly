/* Picking files to upload, and opening stored files.
 *
 * Opening goes through the backend's signed playback URL (short-lived, checked
 * per viewer) and the system browser, which previews PDFs, images and audio
 * natively and offers download/share from there. */

import * as DocumentPicker from "expo-document-picker";
import * as WebBrowser from "expo-web-browser";
import { api } from "@/lib/api";
import type { LocalFile } from "@/lib/upload";

/** Null when the user cancels. */
export async function pickDocument(types: string[]): Promise<LocalFile | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: types, copyToCacheDirectory: true });
  if (res.canceled || !res.assets[0]) return null;
  const a = res.assets[0];
  return {
    uri: a.uri,
    filename: a.name,
    contentType: a.mimeType ?? "application/octet-stream",
    sizeBytes: a.size ?? 0,
  };
}

export async function openAsset(assetId: string): Promise<void> {
  const { url } = await api.getPlayback(assetId);
  await WebBrowser.openBrowserAsync(url);
}

export async function openUrl(url: string): Promise<void> {
  await WebBrowser.openBrowserAsync(url);
}

/** Mirrors the backend's allow-lists in app/services/storage.py. */
export const ATTACHMENT_TYPES = ["image/*", "application/pdf", "audio/*"];
export const MATERIAL_TYPES = ["application/pdf", "image/*", "audio/*"];
