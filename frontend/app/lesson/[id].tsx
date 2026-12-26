import { useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Avatar,
  Button,
  Card,
  Chip,
  Icon,
  SectionHeader,
  Txt,
  type IconName,
} from "@/components/ui";
import { Loader } from "@/components/Screen";
import { api, useMutation, useQuery } from "@/hooks/useApi";
import { useI18n } from "@/lib/i18n";
import { openAsset } from "@/lib/files";
import { colors, radius, spacing, layout, border } from "@/lib/theme";

/* The lesson record behind a row in Lessons -> upcoming.
 *
 * A stack route rather than a tab: it is reached from a card, has a pinned
 * action footer, and should not keep the tab bar under that footer. */
export default function LessonDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t } = useI18n();

  const query = useQuery((o) => api.getLesson(id, o), [id]);
  const cancel = useMutation((lessonId: string) => api.cancelLesson(lessonId));
  const [asking, setAsking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <SafeAreaView style={s.root} edges={["top"]}>
      <Loader query={query}>
        {(lesson) => {
          if (!lesson) {
            return (
              <View style={s.missing}>
                <Icon name="event-busy" size={28} color={colors.onSurfaceVariant} />
                <Txt variant="label" color={colors.onSurfaceVariant}>
                  {t("lessonDetail", "notFound")}
                </Txt>
              </View>
            );
          }

          // Over: finished, cancelled, or past without either being recorded.
          const open = (lesson.status === "confirmed" || lesson.status === "pending") && (lesson.joinable || lesson.countdown !== "");
          const facts: { icon: IconName; label: string; value: string }[] = [
            {
              icon: "event",
              label: t("lessonDetail", "when"),
              value: `${lesson.date} · ${lesson.time}–${lesson.endTime}`,
            },
            {
              icon: "schedule",
              label: t("lessonDetail", "duration"),
              value: `${lesson.duration} ${t("lessonDetail", "minutes")}`,
            },
            { icon: "person", label: t("lessonDetail", "format"), value: lesson.lessonType },
            { icon: "trending-up", label: t("lessonDetail", "level"), value: lesson.level },
          ];

          return (
            <>
              <View style={s.appbar}>
                <Pressable hitSlop={8} onPress={() => router.back()}>
                  <Icon name="arrow-back" size={22} />
                </Pressable>
                <Txt variant="subheading" numberOfLines={1} style={{ flex: 1 }}>
                  {t("lessonDetail", "title")}
                </Txt>
                <Chip
                  label={lesson.statusLabel}
                  tone={lesson.status === "confirmed" ? "tertiary" : "neutral"}
                  icon={lesson.status === "confirmed" ? "check-circle" : "hourglass-empty"}
                />
              </View>

              <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
                {lesson.cover ? (
                  <View style={s.coverWrap}>
                    <Image source={{ uri: lesson.cover }} style={s.cover} resizeMode="cover" />
                    <View style={s.coverBadge}>
                      <Icon name="bolt" size={13} color={colors.onSecondaryFixed} />
                      <Txt variant="micro" color={colors.onSecondaryFixed}>
                        {lesson.countdown}
                      </Txt>
                    </View>
                  </View>
                ) : null}

                <View style={{ gap: spacing.sm }}>
                  <Txt variant="display" color={colors.onSurface}>
                    {lesson.topic}
                  </Txt>
                  <Txt
                    variant="caption"
                    color={colors.onSurfaceVariant}
                  >
                    {lesson.language} · {lesson.tz}
                  </Txt>
                </View>

                <Pressable onPress={() => router.push(`/teacher/${lesson.teacherId}`)}>
                  <Card style={s.teacherCard}>
                    <Avatar name={lesson.teacher} uri={lesson.avatar} size={52} />
                    <View style={{ flex: 1, gap: spacing.xxs }}>
                      <Txt variant="subheading" numberOfLines={1}>
                        {lesson.teacher}
                      </Txt>
                      <Txt
                        variant="caption"
                        color={colors.onSurfaceVariant}
                        numberOfLines={2}
                      >
                        {lesson.teacherHeadline}
                      </Txt>
                    </View>
                    <Icon name="chevron-right" size={20} color={colors.outline} />
                  </Card>
                </Pressable>

                <Card style={{ padding: 0, overflow: "hidden" }}>
                  {facts.map((f, i) => (
                    <View key={f.label} style={[s.factRow, i < facts.length - 1 && s.divider]}>
                      <Icon name={f.icon} size={18} color={colors.primary} />
                      <Txt
                        variant="caption"
                        color={colors.onSurfaceVariant}
                        style={{ flex: 1 }}
                      >
                        {f.label}
                      </Txt>
                      <Txt variant="label" style={{ fontWeight: "700" }}>
                        {f.value}
                      </Txt>
                    </View>
                  ))}
                </Card>

                <View>
                  <SectionHeader title={t("lessonDetail", "objectives")} />
                  <Card style={{ gap: spacing.md }}>
                    {lesson.objectives.map((o) => (
                      <View key={o} style={s.objective}>
                        <Icon name="check-circle" size={17} color={colors.tertiary} />
                        <Txt variant="caption" style={{ flex: 1 }}>
                          {o}
                        </Txt>
                      </View>
                    ))}
                  </Card>
                </View>

                <View>
                  <SectionHeader title={t("lessonDetail", "materials")} />
                  <Card style={{ padding: 0, overflow: "hidden" }}>
                    {lesson.materials.map((m, i) => (
                      <Pressable
                        key={m.id}
                        disabled={!m.assetId}
                        onPress={() => m.assetId && openAsset(m.assetId).catch(() => {})}
                        style={[s.material, i < lesson.materials.length - 1 && s.divider]}
                      >
                        <View style={s.materialIcon}>
                          <Icon name={m.icon} size={19} color={colors.primary} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Txt variant="body" numberOfLines={1}>
                            {m.label}
                          </Txt>
                          <Txt
                            variant="caption"
                            color={colors.onSurfaceVariant}
                          >
                            {m.meta}
                          </Txt>
                        </View>
                        <Icon
                          name={m.assetId ? "open-in-new" : "hourglass-empty"}
                          size={19}
                          color={m.assetId ? colors.primary : colors.outline}
                        />
                      </Pressable>
                    ))}
                  </Card>
                </View>

                <Card style={s.note}>
                  <View style={s.noteHead}>
                    <Icon name="sticky-note-2" size={18} color={colors.tertiary} />
                    <Txt variant="subheading">{t("lessonDetail", "noteTitle")}</Txt>
                  </View>
                  <Txt
                    variant="caption"
                    color={colors.onSurfaceVariant}
                  >
                    {lesson.teacherNote}
                  </Txt>
                </Card>

                <Card style={s.note}>
                  <View style={s.noteHead}>
                    <Icon name="policy" size={18} color={colors.onSurfaceVariant} />
                    <Txt variant="subheading">{t("lessonDetail", "policyTitle")}</Txt>
                  </View>
                  <Txt
                    variant="caption"
                    color={colors.onSurfaceVariant}
                  >
                    {lesson.policy}
                  </Txt>
                </Card>

                {open && lesson.kind === "single" && !asking ? (
                  <View style={s.changes}>
                    {lesson.changeable ? (
                      <Button
                        variant="text"
                        label={t("lessonDetail", "reschedule")}
                        onPress={() => router.push(`/book/${lesson.teacherId}?move=${lesson.id}`)}
                      />
                    ) : null}
                    <Button variant="text" label={t("lessonDetail", "cancel")} onPress={() => setAsking(true)} />
                  </View>
                ) : null}
                {asking ? (
                  <View style={{ gap: spacing.sm }}>
                    <Txt variant="subheading">{t("lessonDetail", "cancelTitle")}</Txt>
                    <Txt variant="label" color={colors.onSurfaceVariant}>
                      {t("lessonDetail", lesson.changeable || lesson.status === "pending" ? "cancelFree" : "cancelLate")}
                    </Txt>
                    {cancel.error ? <Txt variant="label" color={colors.error}>{cancel.error.message}</Txt> : null}
                    <View style={s.changes}>
                      <Button variant="text" label={t("lessonDetail", "keep")} onPress={() => setAsking(false)} />
                      <Button
                        variant="outlined"
                        disabled={cancel.pending}
                        label={t("lessonDetail", "cancelYes")}
                        onPress={async () => {
                          const res = await cancel.run(lesson.id);
                          if (!res) return;
                          setAsking(false);
                          setNotice(t("lessonDetail", res.refunded ? "cancelledRefund" : "cancelledUsed"));
                          query.refetch();
                        }}
                      />
                    </View>
                  </View>
                ) : null}
                {notice ? (
                  <View style={s.notice}>
                    <Icon name="check-circle" size={16} color={colors.tertiary} />
                    <Txt
                      variant="caption"
                      color={colors.onSurfaceVariant}
                      style={{ flex: 1 }}
                    >
                      {notice}
                    </Txt>
                  </View>
                ) : null}
              </ScrollView>

              <SafeAreaView edges={["bottom"]} style={s.footer}>
                <View style={s.footerInner}>
                  <Button
                    variant="outlined"
                    icon="chat-bubble-outline"
                    label={t("lessonDetail", "message")}
                    style={{ flex: 1 }}
                    onPress={() => router.push("/messages")}
                  />
                  {lesson.status === "completed" ? (
                    <Button label={t("lessonDetail", "review")} style={{ flex: 1 }} onPress={() => router.push(`/review/${lesson.id}`)} />
                  ) : !open ? (
                    <Button label={t("lessonDetail", "bookAgain")} style={{ flex: 1 }} onPress={() => router.push(`/book/${lesson.teacherId}`)} />
                  ) : (
                    <Button
                      icon={lesson.joinable ? "videocam" : "lock-clock"}
                      label={t("lessonDetail", lesson.joinable ? "join" : lesson.status === "pending" ? "waiting" : "notYet")}
                      style={{ flex: 1 }}
                      disabled={!lesson.joinable}
                      onPress={() => router.push(`/classroom/${lesson.id}`)}
                    />
                  )}
                </View>
              </SafeAreaView>
            </>
          );
        }}
      </Loader>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  changes: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  root: { flex: 1, backgroundColor: colors.surface },
  missing: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.sm },
  appbar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: layout.gutter,
    height: layout.appBarHeight,
  },
  // Bottom padding clears the pinned footer.
  scroll: { padding: layout.gutter, paddingBottom: layout.footerClearance, gap: layout.section },
  coverWrap: { borderRadius: radius.lg, overflow: "hidden" },
  cover: { width: "100%", aspectRatio: 16 / 9, backgroundColor: colors.surfaceContainerHigh },
  coverBadge: {
    position: "absolute",
    left: 10,
    bottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.secondaryFixed,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  teacherCard: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  factRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg },
  divider: { borderBottomWidth: border.hairline, borderBottomColor: colors.outlineVariant },
  objective: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  material: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg },
  materialIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainerHigh,
    alignItems: "center",
    justifyContent: "center",
  },
  note: { gap: spacing.sm },
  noteHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  notice: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.xs },
  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.surfaceContainerLowest,
    borderTopWidth: border.hairline,
    borderTopColor: colors.outlineVariant,
  },
  footerInner: { flexDirection: "row", gap: spacing.sm, paddingHorizontal: layout.gutter, paddingTop: spacing.md },
});
