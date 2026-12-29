/* The teacher's material library. Opened plainly it is the library: add
 * files, open them. With `?lessonId=` it is a picker: choosing a file
 * attaches it to that lesson, so a sheet is uploaded once and shared. */

import { useState } from "react";
import { errorText } from "@shared/errors";
import { AppBar, Button, Empty, ErrorNote, Icon, Loader, Row, Status } from "../../components/ui";
import { api, type LibraryMaterial } from "../../lib/api";
import { MATERIAL_TYPES, openAsset, pickFile, uploadFile } from "../../lib/files";
import { useQuery } from "../../lib/hooks";
import { useI18n } from "../../lib/i18n";
import type { ScreenProps } from "../../lib/screen";

export default function Library({ query: search }: ScreenProps) {
  const { t, fill, locale } = useI18n();
  const lessonId = search.get("lessonId") ?? "";
  const picking = lessonId.length > 0;
  const query = useQuery((o) => api.listTeacherMaterials(o));
  // One action at a time, keyed by asset id ("upload" for a new file).
  const [busy, setBusy] = useState<string | null>(null);
  const [attached, setAttached] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const run = async (key: string, work: () => Promise<void>) => {
    if (busy) return;
    setError(null);
    setBusy(key);
    try {
      await work();
    } catch (e) {
      setError(errorText(e, locale));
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

  const onRow = (m: LibraryMaterial) =>
    run(m.assetId, async () => {
      if (!picking) return openAsset(m.assetId);
      await attach(m.assetId, m.name);
      query.refetch();
    });

  const used = (m: LibraryMaterial) =>
    m.usedIn === 0 ? t("teacherLibrary", "unused") : m.usedIn === 1 ? t("teacherLibrary", "usedOnce") : fill(t("teacherLibrary", "usedMany"), { n: m.usedIn });

  return (
    <div className="screen screen-narrow">
      <AppBar title="" fallback={picking ? "/schedule" : "/me"} />
      <div className="content content-tight">
        <div className="stack items-start">
          <h1 className="t-title">{t("teacherLibrary", picking ? "pickTitle" : "title")}</h1>
          <p className="t-body muted">{t("teacherLibrary", picking ? "pickLead" : "lead")}</p>
          <Button busy={busy === "upload"} disabled={busy !== null} label={t("teacherLibrary", "upload")} onClick={upload} />
        </div>
        {error ? <ErrorNote>{error}</ErrorNote> : null}
        <Loader query={query}>
          {(items) =>
            items.length === 0 ? (
              <Empty icon="folder-open">{t("teacherLibrary", "empty")}</Empty>
            ) : (
              <div>
                {items.map((m) => {
                  const done = attached.includes(m.assetId);
                  return (
                    <Row
                      key={m.assetId}
                      onClick={done ? undefined : () => void onRow(m)}
                      lead={<Icon name={m.icon} size={24} color="var(--on-surface-variant)" />}
                      title={m.name}
                      meta={`${m.meta} · ${used(m)}`}
                      trailing={
                        busy === m.assetId ? (
                          <span className="spinner spinner-sm" aria-hidden="true" />
                        ) : done ? (
                          <Status label={t("teacherLibrary", "attached")} />
                        ) : picking ? (
                          <span className="t-body semibold c-primary">{t("teacherLibrary", "attach")}</span>
                        ) : (
                          <Icon name="open-in-new" size={20} color="var(--outline)" />
                        )
                      }
                    />
                  );
                })}
              </div>
            )
          }
        </Loader>
      </div>
    </div>
  );
}
