import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppBar } from "@/components/AppBar";
import { AssetVideo } from "@/components/AssetVideo";
import { Loader } from "@/components/Screen";
import { Button, Card, Chip, Icon, ProgressBar, SectionHeader, Txt } from "@/components/ui";
import { api, useMutation, useQuery } from "@/hooks/useApi";
import type { CourseDetail } from "@/lib/api/types";
import { useI18n } from "@/lib/i18n";
import { colors, radius } from "@/lib/theme";

/* A recorded course: the player on top, the lesson list below. Lessons are
 * watched in order, so progress is a single high-water mark. */
export default function CourseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const query = useQuery((o) => api.getCourse(id, o), [id]);

  return (
    <SafeAreaView style={s.root} edges={["top"]}>
      <AppBar title={query.data?.title ?? ""} />
      <Loader query={query}>
        {(course) =>
          course ? (
            <CourseBody initial={course} />
          ) : (
            <View style={s.missing}>
              <Icon name="video-library" size={28} color={colors.onSurfaceVariant} />
              <Txt variant="caption" color={colors.onSurfaceVariant}>
                {t("course", "notFound")}
              </Txt>
            </View>
          )
        }
      </Loader>
    </SafeAreaView>
  );
}

function CourseBody({ initial }: { initial: CourseDetail }) {
  const router = useRouter();
  const { t, fill } = useI18n();
  const [course, setCourse] = useState(initial);
  useEffect(() => setCourse(initial), [initial]);

  const enroll = useMutation((courseId: string, o) => api.enrollInCourse(courseId, o));
  const progress = useMutation(api.recordCourseProgress);

  // Open on the first lesson not yet watched.
  const [current, setCurrent] = useState(() =>
    Math.min(initial.completed, Math.max(0, initial.lessons.length - 1)),
  );
  const lesson = course.lessons[current];

  const doEnroll = async () => {
    const next = await enroll.run(course.id);
    if (next) setCourse(next);
  };

  const markDone = async (index: number) => {
    const next = await progress.run({ courseId: course.id, completed: index + 1 });
    if (next) {
      setCourse(next);
      if (index + 1 < next.lessons.length) setCurrent(index + 1);
    }
  };

  const total = course.lessons.length;

  return (
    <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
      {course.enrolled && lesson?.assetId ? (
        <AssetVideo assetId={lesson.assetId} errorLabel={t("course", "playError")} />
      ) : (
        <View style={s.placeholder}>
          <Icon
            name={course.enrolled ? "hourglass-empty" : "lock-outline"}
            size={30}
            color={colors.inverseOnSurface}
          />
          <Txt variant="caption" color={colors.inverseOnSurface} style={{ textAlign: "center" }}>
            {course.enrolled ? t("course", "notUploaded") : t("course", "enrollHint")}
          </Txt>
        </View>
      )}

      <View style={{ gap: 6 }}>
        <Txt variant="title">{course.title}</Txt>
        <Txt variant="caption" color={colors.onSurfaceVariant}>
          {t("course", "by")} {course.teacher} · {course.level} · ~{course.minutes} min
        </Txt>
        {course.description ? (
          <Txt variant="body" color={colors.onSurfaceVariant} style={{ marginTop: 4 }}>
            {course.description}
          </Txt>
        ) : null}
      </View>

      {course.enrolled ? (
        <View style={{ gap: 6 }}>
          <ProgressBar value={total ? course.completed / total : 0} />
          <Txt variant="micro" color={colors.onSurfaceVariant}>
            {fill(t("course", "progress"), { done: course.completed, total })}
          </Txt>
        </View>
      ) : (
        <Button full label={t("course", "enroll")} icon="play-arrow" onPress={doEnroll} disabled={enroll.pending} />
      )}

      {course.quizId ? (
        <Button
          variant="tonal"
          full
          label={t("course", "practice")}
          icon="headphones"
          onPress={() => router.push(`/quiz/${course.quizId}`)}
        />
      ) : null}

      <View>
        <SectionHeader title={t("course", "lessonsTitle")} trailing={`${total}`} />
        <Card style={{ padding: 0, overflow: "hidden" }}>
          {course.lessons.map((l, i) => {
            const playing = i === current && course.enrolled;
            return (
              <Pressable
                key={l.id}
                disabled={!course.enrolled}
                onPress={() => setCurrent(i)}
                style={[s.row, i < total - 1 && s.divider, playing && s.rowOn]}
              >
                <View style={[s.num, l.done && s.numDone]}>
                  {l.done ? (
                    <Icon name="check" size={16} color={colors.onTertiary} />
                  ) : (
                    <Txt variant="micro">{l.position}</Txt>
                  )}
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt variant="body" numberOfLines={2}>
                    {l.title}
                  </Txt>
                  <Txt variant="micro" color={colors.onSurfaceVariant} style={{ fontWeight: "400" }}>
                    {l.minutes} min
                    {l.assetId ? "" : ` · ${t("course", "notUploaded")}`}
                  </Txt>
                </View>
                {playing ? <Chip label={t("course", "nowPlaying")} tone="primary" icon="play-arrow" /> : null}
              </Pressable>
            );
          })}
        </Card>
      </View>

      {course.enrolled && lesson && !lesson.done ? (
        <Button
          full
          variant="outlined"
          icon="check-circle-outline"
          label={t("course", "markDone")}
          disabled={progress.pending || !lesson.assetId}
          onPress={() => markDone(current)}
        />
      ) : null}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  missing: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8 },
  scroll: { padding: 16, paddingBottom: 40, gap: 20 },
  placeholder: {
    width: "100%",
    aspectRatio: 16 / 9,
    borderRadius: radius.lg,
    backgroundColor: colors.inverseSurface,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 24,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  rowOn: { backgroundColor: colors.primaryFixed },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.outlineVariant },
  num: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.surfaceContainerHigh,
    alignItems: "center",
    justifyContent: "center",
  },
  numDone: { backgroundColor: colors.tertiary },
});
