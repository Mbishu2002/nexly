/* Picking, uploading and opening stored files, on the web.
 *
 * Uploads go straight to storage: the backend hands out a presigned PUT URL,
 * the browser sends the bytes there, then tells the backend it finished.
 * Opening fetches a short-lived signed URL and opens it in a new tab. */

import { api, type MediaAsset, type MediaKind } from "./api";

/** Mirrors the backend's allow-lists in app/services/storage.py. */
export const ATTACHMENT_TYPES = "image/*,application/pdf,audio/*";
export const MATERIAL_TYPES = "application/pdf,image/*,audio/*";
export const VIDEO_TYPES = "video/mp4,video/quicktime,video/webm";
export const AUDIO_TYPES = "audio/mpeg,audio/mp4,audio/aac,audio/ogg,audio/wav,.mp3,.m4a,.aac,.ogg,.wav";

/** Opens the browser's file picker. Null when the user cancels. */
export function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}

export async function uploadFile(kind: MediaKind, file: File): Promise<MediaAsset> {
  const contentType = file.type || "application/octet-stream";
  const ticket = await api.requestUpload({ kind, filename: file.name, contentType, sizeBytes: file.size });
  const res = await fetch(ticket.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType, ...ticket.headers },
    body: file,
  });
  if (!res.ok) throw new Error(`Upload failed: ${res.status}`);
  return api.completeUpload(ticket.assetId);
}

/** Opens the tab first (popup blockers allow it only inside the click), then
 *  points it at the signed URL once it arrives. */
export async function openAsset(assetId: string): Promise<void> {
  const tab = window.open("", "_blank");
  try {
    const { url } = await api.getPlayback(assetId);
    if (tab) {
      tab.opener = null;
      tab.location.href = url;
    } else {
      window.location.assign(url);
    }
  } catch (e) {
    tab?.close();
    throw e;
  }
}

export function openUrl(url: string): void {
  window.open(url, "_blank", "noopener");
}
