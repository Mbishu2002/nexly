import { useState } from "react";
import { errorText } from "@shared/errors";
import { AppBar, Button, Empty, ErrorNote, Loader, Row, Status } from "../../components/ui";
import { api, type ContentCourse } from "../../lib/api";
import { useMutation, useQuery } from "../../lib/hooks";
import { useI18n } from "../../lib/i18n";
import { navigate } from "../../lib/router";

/* The teacher's recorded courses. Each one is written on its own page. */
export default function Content() {
  const { t, fill, locale } = useI18n();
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
    <div className="screen screen-narrow">
      <AppBar title="" fallback="/me" />
      <Loader query={query} page>
        {({ courses }) => (
          <div className="content content-tight">
            <div className="stack items-start">
              <h1 className="t-title">{t("teacherContent", "title")}</h1>
              <p className="t-body muted">{t("teacherContent", "lead")}</p>
              {adding ? (
                <form
                  className="stack-form self-stretch"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const name = title.trim();
                    if (!name) return;
                    const next = await create.run({ title: name });
                    const made = next?.courses.find((c) => !courses.some((x) => x.id === c.id));
                    if (made) navigate(`/teacher-content/${made.id}`);
                  }}
                >
                  <label className="field">
                    <span className="label">{t("teacherContent", "courseTitle")}</span>
                    <input className="input" autoFocus maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
                  </label>
                  {create.error ? <ErrorNote>{errorText(create.error, locale)}</ErrorNote> : null}
                  <div className="row gap-xl">
                    <Button type="submit" busy={create.pending} disabled={!title.trim()} label={t("teacherContent", "create")} />
                    <Button variant="link" className="quiet" label={t("common", "cancel")} onClick={() => setAdding(false)} />
                  </div>
                </form>
              ) : (
                <Button label={t("teacherContent", "newCourse")} onClick={() => setAdding(true)} />
              )}
            </div>
            {courses.length ? (
              <div>
                {courses.map((c) => (
                  <Row
                    key={c.id}
                    to={`/teacher-content/${c.id}`}
                    title={c.title}
                    meta={
                      <>
                        {meta(c)}
                        {c.published ? null : (
                          <span className="block">
                            <Status tone="neutral" label={t("teacherContent", "draft")} />
                          </span>
                        )}
                      </>
                    }
                  />
                ))}
              </div>
            ) : adding ? null : (
              <Empty icon="video-library">{t("teacherContent", "empty")}</Empty>
            )}
          </div>
        )}
      </Loader>
    </div>
  );
}
