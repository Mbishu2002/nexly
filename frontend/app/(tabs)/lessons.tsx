import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Avatar, Button, Card, Chip, Icon, ProgressBar, SectionHeader, Txt } from "@/components/ui";
import { Loader } from "@/components/Screen";
import { api, useQuery } from "@/hooks/useApi";
import { zoneLabel } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { colors, radius, spacing, layout } from "@/lib/theme";

export default function Lessons() {
  const router = useRouter();
  const { t } = useI18n();

  const lessons = useQuery((o) => api.listUpcomingLessons(o));
  const courses = useQuery((o) => api.listCourses(o));

  return (
    <SafeAreaView style={s.root} edges={["top"]}>
      <View style={s.appbar}>
        <Txt variant="title">{t("lessons", "title")}</Txt>
        {lessons.data?.[0] ? <Chip label={zoneLabel(lessons.data[0].tz)} icon="schedule" tone="neutral" /> : null}
      </View>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <View>
          <Loader query={lessons}>
            {(list) => (
              <>
                <SectionHeader
                  title={t("lessons", "upcoming")}
                  trailing={`${list.length} ${t("lessons", "upcomingCount")}`}
                />
                <View style={{ gap: spacing.md }}>
                  {list.map((l) => (
                    <Card key={l.id} style={s.lesson}>
                      <Pressable
                        style={s.lessonTop}
                        onPress={() => router.push(`/lesson/${l.id}`)}
                      >
                        <Avatar name={l.teacher} uri={l.avatar} size={44} />
                        <View style={{ flex: 1, gap: spacing.xxs }}>
                          <Txt variant="subheading" numberOfLines={1}>
                            {l.topic}
                          </Txt>
                          <Txt variant="label" color={colors.onSurfaceVariant}>
                            {l.teacher} · {l.duration} min
                          </Txt>
                        </View>
                        {l.status === "pending" ? (
                          <Chip label={l.statusLabel} tone="secondary" />
                        ) : (
                          <Icon name="chevron-right" size={20} color={colors.outline} />
                        )}
                      </Pressable>

                      <View style={s.when}>
                        <Icon name="event" size={16} color={colors.primary} />
                        <Txt variant="label" style={{ fontWeight: "700" }}>
                          {l.date} · {l.time}
                        </Txt>
                        <Txt variant="caption" color={colors.onSurfaceVariant}>
                          ({zoneLabel(l.tz)})
                        </Txt>
                      </View>

                      <View style={s.lessonActions}>
                        <Button
                          variant="outlined"
                          label={t("common", "message")}
                          icon="chat-bubble-outline"
                          style={{ flex: 1 }}
                          onPress={() => router.push("/messages")}
                        />
                        <Button
                          label={l.joinable ? t("lessons", "join") : t("lessons", "details")}
                          icon={l.joinable ? "videocam" : "info-outline"}
                          style={{ flex: 1 }}
                          onPress={() =>
                            router.push(l.joinable ? `/classroom/${l.id}` : `/lesson/${l.id}`)
                          }
                        />
                      </View>
                    </Card>
                  ))}
                </View>
              </>
            )}
          </Loader>
        </View>

        <Card style={s.groups} onPress={() => router.push("/groups")}>
          <View style={s.courseIcon}>
            <Icon name="groups" size={22} color={colors.tertiary} />
          </View>
          <View style={{ flex: 1, gap: spacing.xxs }}>
            <Txt variant="subheading">{t("groups", "entry")}</Txt>
            <Txt variant="label" color={colors.onSurfaceVariant}>
              {t("groups", "entryHint")}
            </Txt>
          </View>
          <Icon name="chevron-right" size={20} color={colors.outline} />
        </Card>

        <View>
          <SectionHeader title={t("lessons", "coursesTitle")} trailing={t("lessons", "progress")} />
          <Loader query={courses}>
            {(list) => (
              <View style={{ gap: spacing.md }}>
                {list.map((c) => {
                  const pct = c.completed / c.lessons;
                  const done = c.completed === c.lessons;
                  return (
                    <Card key={c.id} style={{ gap: spacing.md }} onPress={() => router.push(`/course/${c.id}`)}>
                      <View style={s.courseTop}>
                        <View style={s.courseIcon}>
                          <Icon
                            name={done ? "workspace-premium" : "play-circle-outline"}
                            size={22}
                            color={colors.primary}
                          />
                        </View>
                        <View style={{ flex: 1, gap: spacing.xxs }}>
                          <Txt variant="subheading" numberOfLines={1}>
                            {c.title}
                          </Txt>
                          <Txt variant="label" color={colors.onSurfaceVariant}>
                            {c.teacher} · {c.level} · ~{c.minutes} {t("lessons", "perLesson")}
                          </Txt>
                        </View>
                        {done ? (
                          <Chip label={t("lessons", "done")} tone="tertiary" icon="check" />
                        ) : (
                          <Icon name="chevron-right" size={20} color={colors.outline} />
                        )}
                      </View>

                      <ProgressBar value={pct} />
                      <View style={s.courseMeta}>
                        <Txt variant="micro" color={colors.onSurfaceVariant}>
                          {c.completed} / {c.lessons} {t("lessons", "lessonsLabel")}
                        </Txt>
                        <Txt variant="micro" color={colors.primary}>
                          {Math.round(pct * 100)}%
                        </Txt>
                      </View>
                    </Card>
                  );
                })}
              </View>
            )}
          </Loader>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  appbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: layout.gutter,
    height: layout.appBarHeight,
  },
  scroll: { padding: layout.gutter, paddingBottom: layout.scrollEnd, gap: layout.section },
  lesson: { gap: spacing.md },
  lessonTop: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  when: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.primaryFixed,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  lessonActions: { flexDirection: "row", gap: spacing.sm },
  courseTop: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  courseIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceContainerHigh,
    alignItems: "center",
    justifyContent: "center",
  },
  groups: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  courseMeta: { flexDirection: "row", justifyContent: "space-between" },
});
