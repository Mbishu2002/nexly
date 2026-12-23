import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppBar } from "@/components/AppBar";
import { Loader } from "@/components/Screen";
import { Button, Card, Icon, Txt } from "@/components/ui";
import { api, useQuery } from "@/hooks/useApi";
import type { LibraryMaterial } from "@/lib/api/types";
import { MATERIAL_TYPES, openAsset, pickDocument } from "@/lib/files";
import { useI18n } from "@/lib/i18n";
import { uploadFile } from "@/lib/upload";
import { colors, spacing, layout, border } from "@/lib/theme";

/* The teacher's material library: every lesson file they have uploaded.
 *
 * Two modes. Opened from the schedule it is the library itself: add files,
 * open them. Opened with `?lessonId=` from a learner's file it is a picker:
 * tapping a file attaches it to that lesson, so a sheet is uploaded once and
 * shared with every learner who needs it. */
export default function TeacherLibraryScreen() {
  const { t, locale } = useI18n();
  const { lessonId } = useLocalSearchParams<{ lessonId?: string }>();
  const picking = typeof lessonId === "string" && lessonId.length > 0;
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

  const upload = () =>
    run("upload", async () => {
      const file = await pickDocument(MATERIAL_TYPES);
      if (!file) return;
      const asset = await uploadFile("lesson_material", file);
      if (picking) {
        await attach(asset.id, file.filename);
      }
      query.refetch();
    });

  const attach = async (assetId: string, name: string) => {
    await api.addLessonMaterial(
      { lessonId: lessonId as string, assetId, label: name.replace(/\.[^.]+$/, "") },
      { locale },
    );
    setAttached((prev) => [...prev, assetId]);
  };

  const onRow = (m: LibraryMaterial) =>
    picking
      ? attached.includes(m.assetId)
        ? undefined
        : run(m.assetId, async () => {
            await attach(m.assetId, m.name);
            query.refetch();
          })
      : run(m.assetId, () => openAsset(m.assetId));

  return (
    <SafeAreaView style={s.root} edges={["top"]}>
      <AppBar title={t("teacherLibrary", picking ? "pickTitle" : "title")} />
      <Loader query={query}>
        {(items) => (
          <ScrollView contentContainerStyle={s.scroll}>
            <Txt variant="body" color={colors.onSurfaceVariant}>
              {t("teacherLibrary", picking ? "pickLead" : "lead")}
            </Txt>

            <Button
              icon="upload-file"
              label={t("teacherLibrary", "upload")}
              variant="tonal"
              disabled={busy !== null}
              onPress={upload}
            />

            {error ? (
              <Txt variant="label" color={colors.error}>
                {t("teacherLibrary", "error")}
              </Txt>
            ) : null}

            {items.length === 0 ? (
              <Txt variant="body" color={colors.onSurfaceVariant}>
                {t("teacherLibrary", "empty")}
              </Txt>
            ) : (
              <Card style={{ padding: 0, overflow: "hidden" }}>
                {items.map((m, i) => {
                  const done = attached.includes(m.assetId);
                  return (
                    <Pressable
                      key={m.assetId}
                      disabled={busy !== null || done}
                      onPress={() => onRow(m)}
                      accessibilityRole="button"
                      accessibilityLabel={m.name}
                      style={({ pressed }) => [s.row, i > 0 && s.divider, pressed && { opacity: 0.7 }]}
                    >
                      <Icon name={m.icon} size={22} color={colors.primary} />
                      <View style={{ flex: 1, gap: spacing.xxs }}>
                        <Txt variant="body" numberOfLines={1}>
                          {m.name}
                        </Txt>
                        <Txt variant="caption" color={colors.onSurfaceVariant}>
                          {m.meta} ·{" "}
                          {m.usedIn > 0
                            ? `${m.usedIn} ${t("teacherLibrary", "usedIn")}`
                            : t("teacherLibrary", "unused")}
                        </Txt>
                      </View>
                      {busy === m.assetId ? (
                        <ActivityIndicator color={colors.primary} />
                      ) : picking ? (
                        <Txt variant="label" color={done ? colors.tertiary : colors.primary}>
                          {t("teacherLibrary", done ? "attached" : "attach")}
                        </Txt>
                      ) : (
                        <Icon name="open-in-new" size={18} color={colors.outline} />
                      )}
                    </Pressable>
                  );
                })}
              </Card>
            )}

            {busy === "upload" ? <ActivityIndicator color={colors.primary} /> : null}
          </ScrollView>
        )}
      </Loader>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  scroll: { padding: layout.gutter, paddingBottom: layout.scrollEnd, gap: layout.block },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg },
  divider: { borderTopWidth: border.hairline, borderTopColor: colors.outlineVariant },
});
