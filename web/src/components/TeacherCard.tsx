import type { Teacher } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { Link } from "../lib/router";
import { useWebT } from "../lib/webStrings";
import { Avatar, Chip, Icon } from "./ui";

/** A teacher in the Discover directory: a row, not a card. The whole row
 *  opens the teacher's page, where the learner can book or message. */
export function TeacherCard({ teacher }: { teacher: Teacher }) {
  const { t } = useI18n();
  const w = useWebT();
  const rating = Number.isInteger(teacher.rating) ? teacher.rating.toFixed(1) : String(Number(teacher.rating.toFixed(2)));
  return (
    <Link to={`/teacher/${teacher.id}`} className="teacher-row">
        <Avatar name={teacher.name} uri={teacher.avatar} size={64} />
        <span className="grow stack-sm gap-2xs">
          <span className="row gap-sm">
            <span className="t-subheading clamp1">{teacher.name}</span>
            <Icon name="verified" size={16} color="var(--primary)" label={w("verified")} />
          </span>
          <span className="t-label muted clamp1">
            {teacher.headline} · {teacher.city}
          </span>
          <span className="row-wrap gap-sm t-label">
            <span className="row gap-xs">
              <Icon name="star" size={15} color="var(--secondary-container)" />
              <strong>{rating}</strong>
              <span className="muted">({teacher.reviews})</span>
            </span>
            {teacher.badge ? <Chip label={teacher.badge} tone="tertiary" /> : null}
          </span>
          {teacher.skills.length ? (
            <span className="row gap-xs t-label muted">
              <Icon name="translate" size={15} />
              <span className="clamp1">{teacher.skills.map((sk) => `${sk.label} ${sk.level}`).join(" · ")}</span>
            </span>
          ) : null}
          <span className="row gap-xs t-label c-tertiary">
            <Icon name={teacher.availability.icon} size={15} />
            <span>{teacher.availability.label}</span>
            {teacher.availability.value ? <strong>{teacher.availability.value}</strong> : null}
          </span>
          {/* The app shows no prices; the API leaves `trial` empty then. */}
          {teacher.trial ? (
            <span className="t-caption muted">
              {t("common", "perLesson")} · {teacher.trial}
            </span>
          ) : null}
        </span>
      <Icon name="chevron-right" size={22} />
    </Link>
  );
}
