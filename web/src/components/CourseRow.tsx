import type { Course } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { Link } from "../lib/router";
import { ProgressBar } from "./ui";

/** A recorded course: its art, title, and how far along the learner is. */
export function CourseRow({ course: c }: { course: Course }) {
  const { t, fill } = useI18n();
  return (
    <Link to={`/course/${c.id}`} className="course-row plain-link">
      <span className="course-art">{c.cover ? <img src={c.cover} alt="" /> : null}</span>
      <span className="grow stack-sm">
        <span className="t-subheading clamp2">{c.title}</span>
        <span className="t-label muted clamp1">
          {c.teacher} · {c.level}
        </span>
        {c.enrolled ? (
          <span className="row gap-md t-label muted">
            <span className="course-track">
              <ProgressBar value={c.lessons ? c.completed / c.lessons : 0} />
            </span>
            <span className="nowrap num">{fill(t("lessons", "lessonsOf"), { done: c.completed, total: c.lessons })}</span>
          </span>
        ) : (
          <span className="t-label muted">
            {c.lessons} {t("lessons", "lessonsLabel")} · {c.minutes} {t("lessons", "perLesson")}
          </span>
        )}
      </span>
    </Link>
  );
}
