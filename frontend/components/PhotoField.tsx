import { useState } from "react";
import { View } from "react-native";
import { Avatar, Button, ErrorNote, Txt } from "./ui";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { pickMedia } from "@/lib/files";
import { useI18n } from "@/lib/i18n";
import { spacing } from "@/lib/theme";
import { uploadFile } from "@/lib/upload";

/** The account's photo, saved as soon as it is chosen. Teachers have the
 *  same photo on their public page. */
export function PhotoField({ name, uri, onChange }: { name: string; uri?: string | null; onChange: () => void }) {
  const { t, locale } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      onChange();
    } catch (e) {
      setError(errorText(e, locale));
    } finally {
      setBusy(false);
    }
  };
  const choose = async () => {
    const file = await pickMedia("images").catch(() => null);
    if (file) await run(async () => api.setAvatar({ assetId: (await uploadFile("avatar", file)).id }));
  };

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.lg }}>
        <Avatar key={uri} name={name} uri={uri} size={80} />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: spacing.xl }}>
            <Button variant="text" busy={busy} label={t("settings", uri ? "changePhoto" : "addPhoto")} onPress={choose} />
            {uri ? <Button variant="text" tone="quiet" disabled={busy} label={t("settings", "removePhoto")} onPress={() => run(() => api.removeAvatar())} /> : null}
          </View>
          <Txt variant="label" muted>
            {t("settings", "photoHint")}
          </Txt>
        </View>
      </View>
      {error ? <ErrorNote>{error}</ErrorNote> : null}
    </View>
  );
}
