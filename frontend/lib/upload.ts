/* Direct-to-storage uploads.
 *
 * The file never passes through the API server: the backend hands out a
 * presigned PUT URL, the device uploads the bytes straight to object storage,
 * then tells the backend the upload finished so it can verify the object. */

import { api } from "@/lib/api";
import type { MediaAsset, MediaKind } from "@/lib/api/types";

export type LocalFile = {
  uri: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
};

export async function uploadFile(kind: MediaKind, file: LocalFile): Promise<MediaAsset> {
  // fetch() on a local file:// URI yields a Blob on iOS, Android and web.
  // Read it first: pickers do not always report the size, and the backend
  // needs it up front to enforce the upload limit.
  const blob = await (await fetch(file.uri)).blob();

  const ticket = await api.requestUpload({
    kind,
    filename: file.filename,
    contentType: file.contentType,
    sizeBytes: file.sizeBytes || blob.size,
  });
  const res = await fetch(ticket.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": file.contentType, ...ticket.headers },
    body: blob,
  });
  if (!res.ok) throw new Error(`Upload failed: ${res.status}`);

  return api.completeUpload(ticket.assetId);
}
