import { useState } from "react";
import { AppBar, Avatar, Button, Card, Chip, Empty, Icon, Loader, SectionHeader, type IconName } from "../components/ui";
import { api } from "../lib/api";
import { openAsset } from "../lib/files";
import { useMutation, useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { Link } from "../lib/router";
import type { ScreenProps } from "../lib/screen";

export default function LessonDetail({ params }: ScreenProps) {
  const { id } = params;
  const { t } = useI18n();
  const query = useQuery((o) => api.getLesson(id, o), [id]);
  const reschedule = useMutation(api.requestReschedule);
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <div className="screen">
      <Loader query={query}>
        {(lesson) => {
          if (!lesson) {
            return (
              <>
                <AppBar title={t("lessonDetail", "title")} fallback="/lessons" />
                <Empty icon="event-busy">{t("lessonDetail", "notFound")}</Empty>
              </>
            );
          }
          const facts: { icon: IconName; label: string; value: string }[] = [
            { icon: "event", label: t("lessonDetail", "when"), value: `${lesson.date} · ${lesson.time}–${lesson.endTime}` },
            { icon: "schedule", label: t("lessonDetail", "duration"), value: `${lesson.duration} ${t("lessonDetail", "minutes")}` },
            { icon: "person", label: t("lessonDetail", "format"), value: lesson.lessonType },
            { icon: "trending-up", label: t("lessonDetail", "level"), value: lesson.level },
          ];
          return (
            <>
              <AppBar
                title={t("lessonDetail", "title")}
                fallback="/lessons"
                trailing={
                  <Chip
                    label={lesson.statusLabel}
                    tone={lesson.status === "confirmed" ? "tertiary" : "neutral"}
                    icon={lesson.status === "confirmed" ? "check-circle" : "hourglass-empty"}
                  />
                }
              />
              <div className="content">
                <div className="split">
                  <div className="stack-lg">
                    {lesson.cover ? (
                      <div className="cover">
                        <img src={lesson.cover} alt="" />
                        <Chip label={lesson.countdown} tone="secondary" icon="bolt" />
                      </div>
                    ) : null}
                    <div className="stack-sm">
                      <h1 className="t-display">{lesson.topic}</h1>
                      <p className="t-caption muted">
                        {lesson.language} · {lesson.tz}
                      </p>
                    </div>

                    <section>
                      <SectionHeader title={t("lessonDetail", "objectives")} />
                      <Card className="stack" >
                        {lesson.objectives.map((o) => (
                          <div key={o} className="row-top" style={{ gap: 8 }}>
                            <Icon name="check-circle" size={17} color="var(--tertiary)" />
                            <span className="t-caption">{o}</span>
                          </div>
                        ))}
                      </Card>
                    </section>

                    <section>
                      <SectionHeader title={t("lessonDetail", "materials")} />
                      <Card className="list">
                        {lesson.materials.map((m) => (
                          <button key={m.id} type="button" className="list-row" disabled={!m.assetId} onClick={() => m.assetId && openAsset(m.assetId).catch(() => {})}>
                            <span className="tile tile-sm">
                              <Icon name={m.icon} size={19} />
                            </span>
                            <span className="grow">
                              <span className="t-body clamp1" style={{ display: "block" }}>{m.label}</span>
                              <span className="t-caption muted">{m.meta}</span>
                            </span>
                            <Icon name={m.assetId ? "open-in-new" : "hourglass-empty"} size={19} color={m.assetId ? "var(--primary)" : "var(--outline)"} />
                          </button>
                        ))}
                      </Card>
                    </section>

                    <div className="grid grid-2">
                      <Card className="stack" >
                        <span className="row">
                          <Icon name="sticky-note-2" size={18} color="var(--tertiary)" />
                          <span className="t-subheading">{t("lessonDetail", "noteTitle")}</span>
                        </span>
                        <p className="t-caption muted">{lesson.teacherNote}</p>
                      </Card>
                      <Card className="stack" >
                        <span className="row">
                          <Icon name="policy" size={18} color="var(--on-surface-variant)" />
                          <span className="t-subheading">{t("lessonDetail", "policyTitle")}</span>
                        </span>
                        <p className="t-caption muted">{lesson.policy}</p>
                      </Card>
                    </div>
                  </div>

                  <aside className="aside-sticky">
                    <Card to={`/teacher/${lesson.teacherId}`} className="row" >
                      <Avatar name={lesson.teacher} uri={lesson.avatar} size={52} />
                      <span className="grow">
                        <span className="t-subheading clamp1" style={{ display: "block" }}>{lesson.teacher}</span>
                        <span className="t-caption muted clamp2">{lesson.teacherHeadline}</span>
                      </span>
                      <Icon name="chevron-right" size={20} color="var(--outline)" />
                    </Card>
                    <Card className="list">
                      {facts.map((f) => (
                        <div key={f.label} className="list-row" style={{ gap: 12 }}>
                          <Icon name={f.icon} size={18} color="var(--primary)" />
                          <span className="t-caption muted grow">{f.label}</span>
                          <span className="t-label bold">{f.value}</span>
                        </div>
                      ))}
                    </Card>
                    <Button
                      variant="text"
                      full
                      icon="event-repeat"
                      busy={reschedule.pending}
                      label={reschedule.pending ? t("lessonDetail", "rescheduling") : t("lessonDetail", "reschedule")}
                      onClick={async () => {
                        const res = await reschedule.run({ lessonId: lesson.id });
                        if (res) setNotice(res.message);
                      }}
                    />
                    {notice ? (
                      <p className="ok-note" role="status">
                        <Icon name="check-circle" size={16} color="var(--tertiary)" />
                        {notice}
                      </p>
                    ) : null}
                    <div className="footer-bar inline-wide">
                      <div className="footer-inner">
                        <div className="btn-row">
                          <Button variant="outlined" icon="chat-bubble-outline" label={t("lessonDetail", "message")} to="/messages" />
                          <Button
                            icon={lesson.joinable ? "videocam" : "lock-clock"}
                            label={lesson.joinable ? t("lessonDetail", "join") : t("lessonDetail", "notYet")}
                            disabled={!lesson.joinable}
                            to={`/classroom/${lesson.id}`}
                          />
                        </div>
                        <Link to={`/report/${lesson.id}`} className="t-label center" style={{ color: "var(--on-surface-variant)" }}>
                          {t("report", "title")}
                        </Link>
                      </div>
                    </div>
                  </aside>
                </div>
              </div>
            </>
          );
        }}
      </Loader>
    </div>
  );
}
