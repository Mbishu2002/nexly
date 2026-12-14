/* The teacher's material library. Opened plainly it is the library: add
 * files, open them. With `?lessonId=` it is a picker: choosing a file
 * attaches it to that lesson, so a sheet is uploaded once and shared. */

import { useState } from "react";
import { AppBar, Button, Card, Icon, Loader } from "../../components/ui";
import { api, type LibraryMaterial } from "../../lib/api";
import { MATERIAL_TYPES, openAsset, pickFile, uploadFile } from "../../lib/files";
import { useQuery } from "../../lib/hooks";
import { useI18n } from "../../lib/i18n";
import type { ScreenProps } from "../../lib/screen";

export default function Library({ query: search }: ScreenProps) {
  const { t, locale } = useI18n();
  const lessonId = search.get("lessonId") ?? "";
  const picking = lessonId.length > 0;
  const query = useQuery((o) => api.listTeacherMaterials(o));
  // One action at a time, keyed by asset id ("upload" for a new file).
  const [busy, setBusy] = useState<string | null>(null);
  const [attached, setAttached] = useState<string[]>([]);
  const [error, setError] = useState(false);

  const run = async (key: string, work: () => Promise<void>) => {
    setError(false);
    setBusy(key);
    try {
      await work();
    } catch {
      setError(true);
    } finally {
      setBusy(null);
    }
  };

  const attach = async (assetId: string, name: string) => {
    await api.addLessonMaterial({ lessonId, assetId, label: name.replace(/\.[^.]+$/, "") }, { locale });
    setAttached((prev) => [...prev, assetId]);
  };

  const upload = async () => {
    // Pick outside `run` so cancelling the dialog doesn't flash a spinner.
    const file = await pickFile(MATERIAL_TYPES);
    if (!file) return;
    await run("upload", async () => {
      const asset = await uploadFile("lesson_material", file);
      if (picking) await attach(asset.id, file.name);
      query.refetch();
    });
  };

  const onRow = (m: LibraryMaterial) => {
    if (picking) {
      if (attached.includes(m.assetId)) return;
      void run(m.assetId, async () => {
        await attach(m.assetId, m.name);
        query.refetch();
      });
    } else {
      void run(m.assetId, () => openAsset(m.assetId));
    }
  };

  return (
    <div className="screen screen-narrow">
      <AppBar title={t("teacherLibrary", picking ? "pickTitle" : "title")} fallback="/schedule" />
      <div className="content">
        <p className="t-body muted">{t("teacherLibrary", picking ? "pickLead" : "lead")}</p>
        <div>
          <Button icon="upload-file" variant="tonal" busy={busy === "upload"} disabled={busy !== null} label={t("teacherLibrary", "upload")} onClick={upload} />
        </div>
        {error ? <p className="error-text" role="alert">{t("teacherLibrary", "error")}</p> : null}
        <Loader query={query}>
          {(items) =>
            items.length === 0 ? (
              <p className="t-body muted">{t("teacherLibrary", "empty")}</p>
            ) : (
              <Card className="list">
                {items.map((m) => {
                  const done = attached.includes(m.assetId);
                  return (
                    <button key={m.assetId} type="button" className="list-row" disabled={busy !== null || done} onClick={() => onRow(m)}>
                      <Icon name={m.icon} size={22} color="var(--primary)" />
                      <div className="grow stack-sm" style={{ gap: 2 }}>
                        <p className="t-body clamp1">{m.name}</p>
                        <p className="t-caption muted">
                          {m.meta} · {m.usedIn > 0 ? `${m.usedIn} ${t("teacherLibrary", "usedIn")}` : t("teacherLibrary", "unused")}
                        </p>
                      </div>
                      {busy === m.assetId ? (
                        <span className="spinner spinner-sm" aria-hidden="true" />
                      ) : picking ? (
                        <span className="t-label" style={{ color: done ? "var(--tertiary)" : "var(--primary)" }}>
                          {t("teacherLibrary", done ? "attached" : "attach")}
                        </span>
                      ) : (
                        <Icon name="open-in-new" size={18} color="var(--outline)" />
                      )}
                    </button>
                  );
                })}
              </Card>
            )
          }
        </Loader>
      </div>
    </div>
  );
}
