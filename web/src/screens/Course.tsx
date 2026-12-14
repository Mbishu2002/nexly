import { useEffect, useState } from "react";
import { AssetVideo } from "../components/AssetVideo";
import { AppBar, Button, Card, Chip, Empty, Icon, Loader, ProgressBar, SectionHeader } from "../components/ui";
import { api, type CourseDetail } from "../lib/api";
import { useMutation, useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import type { ScreenProps } from "../lib/screen";

/* A recorded course: the player, then the lesson list. Progress is a single
 * high-water mark, since lessons are watched in order. */
export default function Course({ params }: ScreenProps) {
  const { id } = params;
  const { t } = useI18n();
  const query = useQuery((o) => api.getCourse(id, o), [id]);
  return (
    <div className="screen">
      <AppBar title={query.data?.title ?? ""} fallback="/lessons" />
      <Loader query={query}>{(course) => (course ? <CourseBody initial={course} /> : <Empty icon="video-library">{t("course", "notFound")}</Empty>)}</Loader>
    </div>
  );
}

function CourseBody({ initial }: { initial: CourseDetail }) {
  const { t, fill } = useI18n();
  const [course, setCourse] = useState(initial);
  useEffect(() => setCourse(initial), [initial]);
  const enroll = useMutation((courseId: string, o) => api.enrollInCourse(courseId, o));
  const progress = useMutation(api.recordCourseProgress);
  const [current, setCurrent] = useState(() => Math.min(initial.completed, Math.max(0, initial.lessons.length - 1)));
  const lesson = course.lessons[current];
  const total = course.lessons.length;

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

  return (
    <div className="content">
      <div className="split">
        <div className="stack-lg">
          {course.enrolled && lesson?.assetId ? (
            <AssetVideo assetId={lesson.assetId} errorLabel={t("course", "playError")} />
          ) : (
            <div className="media-frame">
              <Icon name={course.enrolled ? "hourglass-empty" : "lock-outline"} size={30} />
              <span className="t-label">{course.enrolled ? t("course", "notUploaded") : t("course", "enrollHint")}</span>
            </div>
          )}
          <div className="stack-sm">
            <h1 className="t-title">{course.title}</h1>
            <p className="t-label muted">
              {t("course", "by")} {course.teacher} · {course.level} · ~{course.minutes} min
            </p>
            {course.description ? <p className="t-body muted" style={{ marginTop: 4 }}>{course.description}</p> : null}
          </div>
          {course.enrolled && lesson && !lesson.done ? (
            <Button variant="outlined" icon="check-circle-outline" label={t("course", "markDone")} disabled={progress.pending || !lesson.assetId} onClick={() => markDone(current)} />
          ) : null}
        </div>

        <aside className="aside-sticky">
          {course.enrolled ? (
            <div className="stack-sm">
              <ProgressBar value={total ? course.completed / total : 0} />
              <span className="t-micro muted">{fill(t("course", "progress"), { done: course.completed, total })}</span>
            </div>
          ) : (
            <Button full label={t("course", "enroll")} icon="play-arrow" onClick={doEnroll} busy={enroll.pending} />
          )}
          {course.quizId ? <Button variant="tonal" full label={t("course", "practice")} icon="headphones" to={`/quiz/${course.quizId}`} /> : null}
          <section>
            <SectionHeader title={t("course", "lessonsTitle")} trailing={`${total}`} />
            <Card className="list">
              {course.lessons.map((l, i) => {
                const playing = i === current && course.enrolled;
                return (
                  <button
                    key={l.id}
                    type="button"
                    className={`list-row${playing ? " on" : ""}`}
                    disabled={!course.enrolled}
                    aria-current={playing ? "true" : undefined}
                    onClick={() => setCurrent(i)}
                  >
                    <span className="tile tile-sm" style={l.done ? { background: "var(--tertiary)", color: "var(--on-tertiary)", borderRadius: "50%", width: 30, height: 30 } : { borderRadius: "50%", width: 30, height: 30, color: "var(--on-surface)" }}>
                      {l.done ? <Icon name="check" size={16} /> : <span className="t-micro">{l.position}</span>}
                    </span>
                    <span className="grow">
                      <span className="t-body clamp2" style={{ display: "block" }}>{l.title}</span>
                      <span className="t-caption muted">
                        {l.minutes} min{l.assetId ? "" : ` · ${t("course", "notUploaded")}`}
                      </span>
                    </span>
                    {playing ? <Chip label={t("course", "nowPlaying")} tone="primary" icon="play-arrow" /> : null}
                  </button>
                );
              })}
            </Card>
          </section>
        </aside>
      </div>
    </div>
  );
}
