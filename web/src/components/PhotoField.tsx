import { useState } from "react";
import { errorText } from "@shared/errors";
import { api } from "../lib/api";
import { pickFile, uploadFile } from "../lib/files";
import { useI18n } from "../lib/i18n";
import { Avatar, Button, ErrorNote } from "./ui";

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
    const file = await pickFile("image/jpeg,image/png,image/webp");
    if (file) await run(async () => api.setAvatar({ assetId: (await uploadFile("avatar", file)).id }));
  };

  return (
    <div className="stack-sm">
      <div className="row gap-lg">
        <Avatar name={name} uri={uri ?? undefined} size={88} />
        <div className="grow">
          <div className="row-wrap gap-lg">
            <Button variant="link" busy={busy} label={t("settings", uri ? "changePhoto" : "addPhoto")} onClick={choose} />
            {uri ? <Button variant="link" className="quiet" disabled={busy} label={t("settings", "removePhoto")} onClick={() => run(() => api.removeAvatar())} /> : null}
          </div>
          <p className="hint">{t("settings", "photoHint")}</p>
        </div>
      </div>
      {error ? <ErrorNote>{error}</ErrorNote> : null}
    </div>
  );
}
