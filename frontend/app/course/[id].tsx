import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { AppBar } from "@/components/AppBar";
import { AssetVideo, MediaFrame } from "@/components/AssetVideo";
import { Body, Footer, Loader, Page } from "@/components/Screen";
import { Button, Empty, ErrorNote, Icon, ProgressBar, Section, Txt } from "@/components/ui";
import { api, useMutation, useQuery } from "@/hooks/useApi";
import { errorText } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { colors, layout, radius, spacing } from "@/lib/theme";
import type { CourseDetail } from "@/lib/api/types";

/* A recorded course: the player, then the lesson list. Progress is a single
 * high-water mark, since lessons are watched in order. */
export default function Course() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const query = useQuery((o) => api.getCourse(id, o), [id]);
  return (
    <Page>
      <AppBar fallback="/courses" />
      <Loader query={query} skeleton="detail" page>
        {(course) => (course ? <Detail initial={course} /> : <Empty icon="video-library">{t("course", "notFound")}</Empty>)}
      </Loader>
    </Page>
  );
}

function Detail({ initial }: { initial: CourseDetail }) {
  const { t, fill, locale } = useI18n();
  const [course, setCourse] = useState(initial);
  useEffect(() => setCourse(initial), [initial]);
  const enroll = useMutation((courseId: string, o) => api.enrollInCourse(courseId, o));
  const progress = useMutation(api.recordCourseProgress);
  const [current, setCurrent] = useState(() => Math.min(initial.completed, Math.max(0, initial.lessons.length - 1)));
  const lesson = course.lessons[current];
  const total = course.lessons.length;
  const noneReady = !course.lessons.some((l) => l.assetId);
  const failed = enroll.error ?? progress.error;

  const markDone = async () => {
    const next = await progress.run({ courseId: course.id, completed: current + 1 });
    if (!next) return;
    setCourse(next);
    if (current + 1 < next.lessons.length) setCurrent(current + 1);
  };

  return (
    <>
      <Body>
        <View style={{ gap: spacing.lg }}>
          {course.enrolled && lesson?.assetId ? (
            <AssetVideo key={lesson.assetId} assetId={lesson.assetId} errorLabel={t("course", "playError")} />
          ) : (
            <MediaFrame brand>
              <Txt variant="heading" center color={colors.onPrimary}>
                {course.enrolled || noneReady ? t("course", "videoSoon") : course.title}
              </Txt>
            </MediaFrame>
          )}
          <View style={{ gap: spacing.xs }}>
            {course.enrolled && lesson ? (
              <Txt variant="label" muted>
                {lesson.position}. {lesson.title}
              </Txt>
            ) : null}
            <Txt variant="title">{course.title}</Txt>
            <Txt variant="label" muted>
              {course.level} · {course.minutes} {t("lessons", "perLesson")}
            </Txt>
            <Button variant="text" label={course.teacher} to={`/teacher/${course.teacherId}`} />
            {course.description ? <Txt>{course.description}</Txt> : null}
          </View>
          {course.enrolled ? (
            <View style={{ gap: spacing.sm }}>
              <Txt variant="label" muted>
                {fill(t("course", "progress"), { done: course.completed, total })}
              </Txt>
              <ProgressBar value={total ? course.completed / total : 0} />
              {lesson?.assetId && !lesson.done ? <Button variant="text" busy={progress.pending} label={t("course", "markDone")} onPress={markDone} /> : null}
            </View>
          ) : null}
          {failed ? <ErrorNote>{errorText(failed, locale)}</ErrorNote> : null}
        </View>

        <Section title={t("course", "lessonsTitle")} action={course.quizId ? <Button variant="text" label={t("course", "practice")} to={`/quiz/${course.quizId}`} /> : null}>
          {noneReady && total ? (
            <Txt variant="label" muted>
              {t("course", "allSoon")}
            </Txt>
          ) : null}
          {course.lessons.map((l, i) => {
            const playing = i === current && course.enrolled;
            return (
              <Pressable
                key={l.id}
                onPress={() => setCurrent(i)}
                disabled={!course.enrolled}
                accessibilityRole="button"
                accessibilityState={{ selected: playing, disabled: !course.enrolled }}
                style={({ pressed }) => [s.entry, pressed && { backgroundColor: colors.surfaceContainerLow }, playing && { backgroundColor: colors.primaryFixed }]}
              >
                <View style={[s.key, playing && { backgroundColor: colors.primary }, l.done && { backgroundColor: colors.tertiary }]}>
                  {l.done ? (
                    <Icon name="check" size={16} color={colors.onTertiary} />
                  ) : (
                    <Txt variant="label" color={playing ? colors.onPrimary : colors.onSurfaceVariant}>
                      {l.position}
                    </Txt>
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Txt variant="subheading" numberOfLines={2}>
                    {l.title}
                  </Txt>
                  <Txt variant="label" muted>
                    {l.minutes} min{l.assetId || noneReady ? "" : ` · ${t("course", "notUploaded")}`}
                  </Txt>
                </View>
              </Pressable>
            );
          })}
        </Section>
      </Body>
      {course.enrolled ? null : (
        <Footer>
          <Txt variant="label" muted center>
            {t("course", "enrollHint")}
          </Txt>
          <Button
            full
            label={t("course", "enroll")}
            busy={enroll.pending}
            onPress={async () => {
              const next = await enroll.run(course.id);
              if (next) setCourse(next);
            }}
          />
        </Footer>
      )}
    </>
  );
}

const s = StyleSheet.create({
  entry: { flexDirection: "row", alignItems: "center", gap: spacing.lg, paddingVertical: layout.rowY, paddingHorizontal: spacing.md, marginHorizontal: -spacing.md, borderRadius: radius.md },
  key: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceContainer },
});
