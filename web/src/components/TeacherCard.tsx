import type { Teacher } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { Avatar, Button, Card, Chip, Icon, Rating } from "./ui";

export function TeacherCard({ teacher }: { teacher: Teacher }) {
  const { t } = useI18n();
  return (
    <Card className="stack" >
      <div className="band band-neutral" style={{ padding: "6px 8px" }}>
        <span className="play play-sm">
          <Icon name="play-arrow" size={18} />
        </span>
        <Icon name={teacher.sampleIcon} size={15} color="var(--on-surface-variant)" />
        <span className="t-micro muted clamp1 grow">{teacher.sampleLabel}</span>
        <Chip label={teacher.badge} tone="tertiary" />
      </div>

      <div className="row-top">
        <Avatar name={teacher.name} uri={teacher.avatar} size={52} />
        <div className="grow stack-sm" style={{ gap: 2 }}>
          <div className="row">
            <h3 className="t-subheading clamp1">{teacher.name}</h3>
            <Icon name="verified" size={15} color="var(--primary)" label="Verified" />
          </div>
          <p className="t-label muted clamp2">
            {teacher.headline} • {teacher.city}
          </p>
          <Rating value={teacher.rating} count={teacher.reviews} />
        </div>
      </div>

      <div className="row-wrap">
        {teacher.skills.map((sk) => (
          <span key={sk.label} className="chip chip-neutral" style={{ borderRadius: "var(--r-sm)" }}>
            {sk.label} <span className="regular">{sk.level}</span>
          </span>
        ))}
      </div>

      <div className="band band-tertiary t-label">
        <Icon name={teacher.availability.icon} size={16} color="var(--tertiary)" />
        <span className="muted">{teacher.availability.label}</span>
        <strong>{teacher.availability.value}</strong>
        {teacher.availability.note ? <span className="t-caption muted">{teacher.availability.note}</span> : null}
      </div>

      {/* The app shows no prices; the API leaves `trial` empty then. */}
      {teacher.trial ? (
        <p className="t-caption muted">
          {t("common", "perLesson")} · {teacher.trial}
        </p>
      ) : null}

      <div className="btn-row" style={{ marginTop: "auto" }}>
        <Button variant="outlined" label={t("discover", "viewProfile")} icon="person" to={`/teacher/${teacher.id}`} />
        <Button label={t("discover", "book")} icon="calendar-today" to={`/book/${teacher.id}`} />
      </div>
    </Card>
  );
}
