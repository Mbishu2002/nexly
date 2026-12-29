import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { AppBar } from "@/components/AppBar";
import { Body, Loader, Page } from "@/components/Screen";
import { Button, Empty, ErrorNote, Field, Row, Status, Txt } from "@/components/ui";
import { api, useMutation, useQuery } from "@/hooks/useApi";
import { errorText } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { spacing } from "@/lib/theme";
import type { ContentCourse } from "@/lib/api/types";

/* The teacher's recorded courses. Each one is written on its own page. */
export default function Content() {
  const { t, fill, locale } = useI18n();
  const router = useRouter();
  const query = useQuery((o) => api.getTeacherContent(o));
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const create = useMutation(api.createCourse);

  const meta = (c: ContentCourse) =>
    [
      c.lessons.length === 1 ? t("teacherContent", "oneLesson") : fill(t("teacherContent", "lessonCount"), { n: c.lessons.length }),
      c.enrolled === 1 ? t("teacherContent", "oneLearner") : c.enrolled ? fill(t("teacherContent", "learnerCount"), { n: c.enrolled }) : "",
    ]
      .filter(Boolean)
      .join(" · ");

  return (
    <Page>
      <AppBar fallback="/me" />
      <Loader query={query} page>
        {({ courses }) => (
          <Body tight>
            <View style={{ gap: spacing.md }}>
              <Txt variant="title">{t("teacherContent", "title")}</Txt>
              <Txt muted>{t("teacherContent", "lead")}</Txt>
              {adding ? (
                <>
                  <Field label={t("teacherContent", "courseTitle")} autoFocus maxLength={200} value={title} onChangeText={setTitle} />
                  {create.error ? <ErrorNote>{errorText(create.error, locale)}</ErrorNote> : null}
                  <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xl }}>
                    <Button
                      busy={create.pending}
                      disabled={!title.trim()}
                      label={t("teacherContent", "create")}
                      onPress={async () => {
                        const next = await create.run({ title: title.trim() });
                        const made = next?.courses.find((c) => !courses.some((x) => x.id === c.id));
                        if (!made) return;
                        setAdding(false);
                        setTitle("");
                        router.push(`/teacher-content/${made.id}`);
                      }}
                    />
                    <Button variant="text" tone="quiet" label={t("common", "cancel")} onPress={() => setAdding(false)} />
                  </View>
                </>
              ) : (
                <Button label={t("teacherContent", "newCourse")} onPress={() => setAdding(true)} style={{ alignSelf: "flex-start" }} />
              )}
            </View>
            {courses.length ? (
              <View>
                {courses.map((c) => (
                  <Row
                    key={c.id}
                    to={`/teacher-content/${c.id}`}
                    title={c.title}
                    meta={
                      <>
                        <Txt variant="label" muted>
                          {meta(c)}
                        </Txt>
                        {c.published ? null : <Status tone="neutral" label={t("teacherContent", "draft")} />}
                      </>
                    }
                  />
                ))}
              </View>
            ) : adding ? null : (
              <Empty icon="video-library">{t("teacherContent", "empty")}</Empty>
            )}
          </Body>
        )}
      </Loader>
    </Page>
  );
}
