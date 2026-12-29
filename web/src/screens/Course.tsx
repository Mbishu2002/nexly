import { useEffect, useState } from "react";
import { errorText } from "@shared/errors";
import { AssetVideo } from "../components/AssetVideo";
import { AppBar, Button, Empty, ErrorNote, Icon, Loader, ProgressBar, Section } from "../components/ui";
import { api, type CourseDetail } from "../lib/api";
import { useMutation, useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { Link } from "../lib/router";
import type { ScreenProps } from "../lib/screen";

/* A recorded course: the player, then the lesson list. Progress is a single
 * high-water mark, since lessons are watched in order. */
export default function Course({ params }: ScreenProps) {
  const { id } = params;
  const { t } = useI18n();
  const query = useQuery((o) => api.getCourse(id, o), [id]);
  return (
    <div className="screen">
      <AppBar title="" fallback="/courses" />
      <Loader query={query} skeleton="detail" page>
        {(course) => (course ? <CourseBody initial={course} /> : <Empty icon="video-library">{t("course", "notFound")}</Empty>)}
      </Loader>
    </div>
  );
}

function CourseBody({ initial }: { initial: CourseDetail }) {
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
    <div className="content">
      <div className="split">
        <div className="sections">
          <div className="stack-lg">
            {course.enrolled && lesson?.assetId ? (
              <AssetVideo key={lesson.assetId} assetId={lesson.assetId} errorLabel={t("course", "playError")} />
            ) : (
              <div className="media-frame ndop">
                <span className="t-heading">{course.enrolled || noneReady ? t("course", "videoSoon") : course.title}</span>
              </div>
            )}
            <header className="stack-sm">
              {course.enrolled && lesson ? <p className="t-label muted">{`${lesson.position}. ${lesson.title}`}</p> : null}
              <div className="row between items-start gap-xl">
                <h1 className="t-title">{course.title}</h1>
                {course.enrolled && lesson?.assetId && !lesson.done ? (
                  <Button variant="link" className="nowrap" busy={progress.pending} label={t("course", "markDone")} onClick={markDone} />
                ) : null}
              </div>
              <p className="t-label muted">
                <Link to={`/teacher/${course.teacherId}`}>{course.teacher}</Link> · {course.level} · {course.minutes} {t("lessons", "perLesson")}
              </p>
              {course.description ? <p className="t-body measure">{course.description}</p> : null}
            </header>
            {failed ? <ErrorNote>{errorText(failed, locale)}</ErrorNote> : null}
          </div>
        </div>

        <aside className="stack-lg">
          {course.enrolled ? (
            <div className="stack-sm">
              <span className="t-label muted">{fill(t("course", "progress"), { done: course.completed, total })}</span>
              <ProgressBar value={total ? course.completed / total : 0} />
            </div>
          ) : (
            <div className="stack items-start">
              <Button
                label={t("course", "enroll")}
                busy={enroll.pending}
                onClick={async () => {
                  const next = await enroll.run(course.id);
                  if (next) setCourse(next);
                }}
              />
              <p className="t-label muted">{t("course", "enrollHint")}</p>
            </div>
          )}
          <Section title={t("course", "lessonsTitle")} action={course.quizId ? <Button variant="link" label={t("course", "practice")} to={`/quiz/${course.quizId}`} /> : null}>
            {noneReady && total ? <p className="t-label muted">{t("course", "allSoon")}</p> : null}
            {course.lessons.map((l, i) => {
              const playing = i === current && course.enrolled;
              return (
                <button
                  key={l.id}
                  type="button"
                  className={`list-row entry-row${playing ? " on" : ""}`}
                  disabled={!course.enrolled}
                  aria-current={playing ? "true" : undefined}
                  onClick={() => setCurrent(i)}
                >
                  <span className={`choice-key${l.done ? " done" : playing ? " picked" : ""}`} aria-hidden="true">
                    {l.done ? <Icon name="check" size={16} /> : l.position}
                  </span>
                  <span className="grow">
                    <span className="t-subheading clamp2">{l.title}</span>
                    <span className="t-label muted">
                      {l.minutes} min{l.assetId || noneReady ? "" : ` · ${t("course", "notUploaded")}`}
                    </span>
                  </span>
                </button>
              );
            })}
          </Section>
        </aside>
      </div>
    </div>
  );
}
