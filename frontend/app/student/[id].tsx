import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppBar } from "@/components/AppBar";
import { Loader } from "@/components/Screen";
import { Avatar, Button, Card, Chip, Icon, SectionHeader, Txt, withFont } from "@/components/ui";
import { api, useMutation, useQuery } from "@/hooks/useApi";
import type { LearnerDetail, LearnerNoteKind } from "@/lib/api/types";
import { useI18n } from "@/lib/i18n";
import { MATERIAL_TYPES, pickDocument } from "@/lib/files";
import { uploadFile } from "@/lib/upload";
import { colors, radius, spacing, layout, border } from "@/lib/theme";

/* A teacher's file on one learner: their private note, the lesson history
 * and a shortcut to the conversation. */
export default function StudentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const query = useQuery((o) => api.getLearner(id, o), [id]);

  return (
    <SafeAreaView style={s.root} edges={["top"]}>
      <AppBar title={query.data?.learner.name ?? ""} />
      <Loader query={query}>
        {(detail) =>
          detail ? (
            <Body initial={detail} />
          ) : (
            <View style={s.missing}>
              <Icon name="person-off" size={28} color={colors.onSurfaceVariant} />
              <Txt variant="label" color={colors.onSurfaceVariant}>
                {t("student", "notFound")}
              </Txt>
            </View>
          )
        }
      </Loader>
    </SafeAreaView>
  );
}

function Body({ initial }: { initial: LearnerDetail }) {
  const router = useRouter();
  const { t } = useI18n();
  const [detail, setDetail] = useState(initial);
  const [note, setNote] = useState(initial.learner.note ?? "");
  const [kind, setKind] = useState<LearnerNoteKind>(
    initial.learner.noteKind === "goal" || initial.learner.noteKind === "info"
      ? initial.learner.noteKind
      : "text",
  );
  const [saved, setSaved] = useState(false);
  const save = useMutation(api.saveLearnerNote);
  const { locale } = useI18n();
  const [attaching, setAttaching] = useState<string | null>(null);
  const [attached, setAttached] = useState<string[]>([]);
  const [attachError, setAttachError] = useState<string | null>(null);

  // Share a file with the learner for one upcoming lesson; it appears in
  // their lesson screen under materials.
  const attachMaterial = async (lessonId: string) => {
    setAttachError(null);
    const file = await pickDocument(MATERIAL_TYPES).catch(() => null);
    if (!file) return;
    setAttaching(lessonId);
    try {
      const asset = await uploadFile("lesson_material", file);
      await api.addLessonMaterial(
        { lessonId, assetId: asset.id, label: file.filename.replace(/\.[^.]+$/, "") },
        { locale },
      );
      setAttached((prev) => [...prev, lessonId]);
    } catch {
      setAttachError(lessonId);
    } finally {
      setAttaching(null);
    }
  };
  useEffect(() => setDetail(initial), [initial]);

  const l = detail.learner;
  const dirty = note.trim() !== (l.note ?? "").trim() || (note.trim() !== "" && kind !== (l.noteKind ?? "text"));

  const submit = async () => {
    const next = await save.run({ learnerId: l.id, body: note.trim(), kind });
    if (next) {
      setDetail(next);
      setSaved(true);
    }
  };

  const statusLabel: Record<string, string> = {
    completed: t("student", "statusCompleted"),
    confirmed: t("student", "statusConfirmed"),
    pending: t("student", "statusPending"),
    cancelled: t("student", "statusCancelled"),
  };

  const kinds: { id: LearnerNoteKind; label: string }[] = [
    { id: "text", label: t("student", "kindText") },
    { id: "goal", label: t("student", "kindGoal") },
    { id: "info", label: t("student", "kindInfo") },
  ];

  return (
    <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
      <Card style={s.header}>
        <Avatar name={l.name} size={60} />
        <View style={{ flex: 1, gap: spacing.sm }}>
          <Txt variant="title">
            {l.flag} {l.name}
          </Txt>
          <View style={s.chips}>
            <Chip label={l.statusLabel} tone="primary" />
            <Chip label={`${t("student", "level")} ${detail.level}`} />
          </View>
          <Txt variant="label" color={colors.onSurfaceVariant}>
            {detail.lessonsCompleted} {t("student", "completed")} · {detail.lessonsUpcoming}{" "}
            {t("student", "upcoming")}
          </Txt>
        </View>
      </Card>

      {detail.threadId ? (
        <Button
          full
          icon="chat"
          label={t("student", "message")}
          onPress={() => router.push(`/chat/${detail.threadId}`)}
        />
      ) : null}

      <Card style={{ gap: spacing.md }}>
        <Txt variant="subheading">{t("student", "noteTitle")}</Txt>
        <Txt variant="caption" color={colors.onSurfaceVariant}>
          {t("student", "noteLead")}
        </Txt>
        <View style={s.chips}>
          {kinds.map((k) => (
            <Chip
              key={k.id}
              label={k.label}
              selected={kind === k.id}
              onPress={() => {
                setKind(k.id);
                setSaved(false);
              }}
            />
          ))}
        </View>
        <TextInput
          value={note}
          onChangeText={(v) => {
            setNote(v);
            setSaved(false);
          }}
          placeholder={t("student", "notePlaceholder")}
          placeholderTextColor={colors.outline}
          multiline
          maxLength={4000}
          style={withFont(s.input)}
        />
        <Button
          label={saved ? t("settings", "saved") : t("student", "saveNote")}
          icon={saved ? "check" : "save"}
          disabled={save.pending || !dirty}
          onPress={submit}
        />
        {save.error ? (
          <Txt variant="label" color={colors.error}>
            {t("settings", "saveError")}
          </Txt>
        ) : null}
      </Card>

      <View>
        <SectionHeader title={t("student", "historyTitle")} />
        <Txt variant="caption" color={colors.onSurfaceVariant} style={{ marginBottom: spacing.sm }}>
          {t("student", "attachHint")}
        </Txt>
        {detail.lessons.length === 0 ? (
          <Txt variant="label" color={colors.onSurfaceVariant}>
            {t("student", "noLessons")}
          </Txt>
        ) : (
          <Card style={{ padding: 0, overflow: "hidden" }}>
            {detail.lessons.map((row, i) => (
              <View key={row.id} style={[s.row, i < detail.lessons.length - 1 && s.divider]}>
                <Icon name="event" size={18} color={colors.onSurfaceVariant} />
                <View style={{ flex: 1, gap: spacing.xxs }}>
                  <Txt variant="body" numberOfLines={1}>
                    {row.topic}
                  </Txt>
                  <Txt variant="caption" color={colors.onSurfaceVariant}>
                    {row.date} · {row.time}
                  </Txt>
                </View>
                <Chip
                  label={statusLabel[row.status] ?? row.status}
                  tone={row.status === "completed" ? "tertiary" : "neutral"}
                />
                {row.status === "confirmed" || row.status === "pending" ? (
                  <Pressable
                    hitSlop={8}
                    disabled={attaching !== null}
                    onPress={() => router.push({ pathname: "/teacher-library", params: { lessonId: row.id } })}
                    accessibilityLabel={t("teacherLibrary", "pickTitle")}
                  >
                    <Icon name="library-books" size={20} color={colors.primary} />
                  </Pressable>
                ) : null}
                {row.status === "confirmed" || row.status === "pending" ? (
                  <Pressable
                    hitSlop={8}
                    disabled={attaching !== null}
                    onPress={() => attachMaterial(row.id)}
                    accessibilityLabel={t("student", "attachMaterial")}
                  >
                    <Icon
                      name={
                        attaching === row.id
                          ? "hourglass-top"
                          : attached.includes(row.id)
                            ? "check-circle"
                            : attachError === row.id
                              ? "error-outline"
                              : "attach-file"
                      }
                      size={20}
                      color={attachError === row.id ? colors.error : colors.primary}
                    />
                  </Pressable>
                ) : null}
              </View>
            ))}
          </Card>
        )}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  missing: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.sm },
  scroll: { padding: layout.gutter, paddingBottom: layout.scrollEnd, gap: layout.section },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.lg },
  chips: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" },
  input: {
    minHeight: 110,
    textAlignVertical: "top",
    backgroundColor: colors.surfaceContainerLowest,
    borderWidth: border.hairline,
    borderColor: colors.outlineVariant,
    borderRadius: radius.md,
    padding: spacing.md,
    fontSize: 15,
    color: colors.onSurface,
  },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg },
  divider: { borderBottomWidth: border.hairline, borderBottomColor: colors.outlineVariant },
});
