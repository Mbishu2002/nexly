import { useState } from "react";
import { errorText } from "@shared/errors";
import { pickFile, uploadFile, VIDEO_TYPES } from "../lib/files";
import { useI18n } from "../lib/i18n";
import { AssetVideo } from "./AssetVideo";
import { Button, ErrorNote } from "./ui";

/** The teacher's introduction: play it, add it or replace it. The file goes
 *  straight to storage, then `save` links it. */
export function IntroVideo({
  assetId,
  src,
  save,
}: {
  /** A private upload, played from a signed link. */
  assetId?: string | null;
  /** A public address. */
  src?: string | null;
  save: (assetId: string) => Promise<unknown>;
}) {
  const { t, locale } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const has = Boolean(assetId || src);

  const pick = async () => {
    const file = await pickFile(VIDEO_TYPES);
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const asset = await uploadFile("lesson_intro", file);
      await save(asset.id);
    } catch (e) {
      setError(errorText(e, locale));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack items-start">
      {assetId ? (
        <AssetVideo key={assetId} assetId={assetId} errorLabel={t("course", "playError")} />
      ) : src ? (
        <div className="media-frame">
          <video key={src} src={src} controls preload="metadata" aria-label={t("teacher", "videoTitle")} />
        </div>
      ) : null}
      <Button variant="link" busy={busy} label={t("apply", busy ? "uploading" : has ? "replace" : "upload")} onClick={pick} />
      {error ? <ErrorNote>{error}</ErrorNote> : null}
    </div>
  );
}
