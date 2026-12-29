import type { Teacher } from "../lib/api";
import { fmtRating } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { Link } from "../lib/router";
import { Avatar, Icon } from "./ui";

/** A teacher in the Discover directory. The whole row opens the teacher's
 *  page, where the learner can book or message. On large screens the facts
 *  line up in columns down the list. */
export function TeacherCard({ teacher }: { teacher: Teacher }) {
  const { t } = useI18n();
  const next = teacher.availability;
  return (
    <Link to={`/teacher/${teacher.id}`} className="teacher-row">
      <Avatar name={teacher.name} uri={teacher.avatar} size={56} />
      <span className="teacher-cols">
        <span className="tc-who">
          <span className="t-subheading clamp1 block">{teacher.name}</span>
          <span className="t-label muted clamp1 block">{teacher.headline}</span>
        </span>
        <span className="tc-langs t-label clamp1">{teacher.skills.map((sk) => sk.label).join(", ")}</span>
        <span className="tc-rating t-label nowrap">
          {teacher.reviews ? (
            <>
              <Icon name="star" size={15} color="var(--secondary-container)" /> <strong>{fmtRating(teacher.rating)}</strong>{" "}
              <span className="muted">({teacher.reviews})</span>
            </>
          ) : (
            <span className="muted">{t("discover", "newTeacher")}</span>
          )}
        </span>
        <span className={`tc-next t-label${next.value ? " c-tertiary" : " muted"}`}>
          {next.value ? (
            <>
              <span className="tc-next-label">{next.label} </span>
              <strong>{next.value}</strong>
            </>
          ) : (
            next.label
          )}
        </span>
      </span>
      <Icon name="chevron-right" size={22} />
    </Link>
  );
}
