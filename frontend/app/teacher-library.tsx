/* The teacher's material library. Opened plainly it is the library: add
 * files, open them. With `?lessonId=` it is a picker: choosing a file
 * attaches it to that lesson, so a sheet is uploaded once and shared. */

import { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { AppBar } from "@/components/AppBar";
import { Body, Loader, Page } from "@/components/Screen";
import { Button, Empty, ErrorNote, Icon, Row, Status, Txt } from "@/components/ui";
import { api, useQuery } from "@/hooks/useApi";
import { errorText } from "@/lib/errors";
import { MATERIAL_TYPES, openAsset, pickDocument } from "@/lib/files";
import { useI18n } from "@/lib/i18n";
import { colors, spacing } from "@/lib/theme";
import { uploadFile } from "@/lib/upload";
import type { LibraryMaterial } from "@/lib/api/types";

export default function Library() {
  const { t, fill, locale } = useI18n();
  const { lessonId = "" } = useLocalSearchParams<{ lessonId?: string }>();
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
    // Pick outside `run` so cancelling the picker doesn't flash a spinner.
    const file = await pickDocument(MATERIAL_TYPES).catch(() => null);
    if (!file) return;
    await run("upload", async () => {
      const asset = await uploadFile("lesson_material", file);
      if (picking) await attach(asset.id, file.filename);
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
    <Page>
      <AppBar fallback={picking ? "/schedule" : "/me"} />
      <Body tight>
        <View style={{ gap: spacing.md }}>
          <Txt variant="title">{t("teacherLibrary", picking ? "pickTitle" : "title")}</Txt>
          <Txt muted>{t("teacherLibrary", picking ? "pickLead" : "lead")}</Txt>
          <Button busy={busy === "upload"} disabled={busy !== null} label={t("teacherLibrary", "upload")} onPress={upload} style={{ alignSelf: "flex-start" }} />
        </View>
        {error ? <ErrorNote>{error}</ErrorNote> : null}
        <Loader query={query}>
          {(items) =>
            items.length === 0 ? (
              <Empty icon="folder-open">{t("teacherLibrary", "empty")}</Empty>
            ) : (
              <View>
                {items.map((m) => {
                  const done = attached.includes(m.assetId);
                  return (
                    <Row
                      key={m.assetId}
                      onPress={done ? undefined : () => void onRow(m)}
                      lead={<Icon name={m.icon} size={24} color={colors.onSurfaceVariant} />}
                      title={m.name}
                      meta={`${m.meta} · ${used(m)}`}
                      trailing={
                        busy === m.assetId ? (
                          <ActivityIndicator color={colors.primary} />
                        ) : done ? (
                          <Status label={t("teacherLibrary", "attached")} />
                        ) : picking ? (
                          <Txt bold color={colors.primary}>
                            {t("teacherLibrary", "attach")}
                          </Txt>
                        ) : (
                          <Icon name="open-in-new" size={20} color={colors.outline} />
                        )
                      }
                    />
                  );
                })}
              </View>
            )
          }
        </Loader>
      </Body>
    </Page>
  );
}
