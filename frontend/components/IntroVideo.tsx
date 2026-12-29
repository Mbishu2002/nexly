import { useState } from "react";
import { View } from "react-native";
import { AssetVideo, VideoFrame } from "./AssetVideo";
import { Button, ErrorNote } from "./ui";
import { errorText } from "@/lib/errors";
import { pickMedia } from "@/lib/files";
import { useI18n } from "@/lib/i18n";
import { spacing } from "@/lib/theme";
import { uploadFile } from "@/lib/upload";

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

  const pick = async () => {
    const file = await pickMedia("videos").catch(() => null);
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      await save((await uploadFile("lesson_intro", file)).id);
    } catch (e) {
      setError(errorText(e, locale));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: spacing.sm }}>
      {assetId ? <AssetVideo key={assetId} assetId={assetId} errorLabel={t("course", "playError")} /> : src ? <VideoFrame url={src} /> : null}
      <Button variant="text" busy={busy} label={t("apply", busy ? "uploading" : assetId || src ? "replace" : "upload")} onPress={pick} />
      {error ? <ErrorNote>{error}</ErrorNote> : null}
    </View>
  );
}
