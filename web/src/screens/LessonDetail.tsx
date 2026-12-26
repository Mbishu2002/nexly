import { useRef, useState } from "react";
import { AppBar, Avatar, Button, Chip, Empty, ErrorNote, Icon, Loader, SectionHeader, type IconName } from "../components/ui";
import { api } from "../lib/api";
import { openAsset } from "../lib/files";
import { useMutation, useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { zoneLabel } from "@shared/dates";
import { Link } from "../lib/router";
import type { ScreenProps } from "../lib/screen";

export default function LessonDetail({ params }: ScreenProps) {
  const { id } = params;
  const { t } = useI18n();
  const query = useQuery((o) => api.getLesson(id, o), [id]);
  const cancel = useMutation((lessonId: string) => api.cancelLesson(lessonId));
  const dialog = useRef<HTMLDialogElement>(null);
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
          // Over: finished, cancelled, or past without either being recorded.
          const open = (lesson.status === "confirmed" || lesson.status === "pending") && (lesson.joinable || lesson.countdown !== "");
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
                        {lesson.countdown ? <Chip label={lesson.countdown} tone="secondary" icon="bolt" /> : null}
                      </div>
                    ) : null}
                    <div className="stack-sm">
                      <h1 className="t-display">{lesson.topic}</h1>
                      <p className="t-caption muted">
                        {[lesson.language, zoneLabel(lesson.tz)].filter(Boolean).join(" · ")}
                      </p>
                    </div>

                    {lesson.objectives.length ? <section>
                      <SectionHeader title={t("lessonDetail", "objectives")} />
                      <ul className="checklist">
                        {lesson.objectives.map((o) => (
                          <li key={o}>
                            <Icon name="check-circle" size={18} color="var(--tertiary)" />
                            <span className="t-body">{o}</span>
                          </li>
                        ))}
                      </ul>
                    </section> : null}

                    {lesson.materials.length ? <section>
                      <SectionHeader title={t("lessonDetail", "materials")} />
                      <div className="group">
                        {lesson.materials.map((m) => (
                          <button key={m.id} type="button" className="list-row" disabled={!m.assetId} onClick={() => m.assetId && openAsset(m.assetId).catch(() => {})}>
                            <span className="tile tile-sm">
                              <Icon name={m.icon} size={19} />
                            </span>
                            <span className="grow">
                              <span className="t-body clamp1 block">{m.label}</span>
                              <span className="t-caption muted">{m.meta}</span>
                            </span>
                            <Icon name={m.assetId ? "open-in-new" : "hourglass-empty"} size={19} color={m.assetId ? "var(--primary)" : "var(--outline)"} />
                          </button>
                        ))}
                      </div>
                    </section> : null}

                    <div className="grid grid-2 gap-xl">
                      {lesson.teacherNote ? <section className="stack-sm">
                        <h2 className="row t-subheading">
                          <Icon name="sticky-note-2" size={18} color="var(--tertiary)" />
                          {t("lessonDetail", "noteTitle")}
                        </h2>
                        <p className="t-label muted">{lesson.teacherNote}</p>
                      </section> : null}
                      {open ? <section className="stack-sm">
                        <h2 className="row t-subheading">
                          <Icon name="policy" size={18} color="var(--on-surface-variant)" />
                          {t("lessonDetail", "policyTitle")}
                        </h2>
                        <p className="t-label muted">{lesson.policy}</p>
                      </section> : null}
                    </div>
                  </div>

                  <aside className="aside-sticky">
                    <div className="panel">
                      <Link to={`/teacher/${lesson.teacherId}`} className="row gap-md plain-link">
                        <Avatar name={lesson.teacher} uri={lesson.avatar} size={52} />
                        <span className="grow">
                          <span className="t-subheading clamp1 block">{lesson.teacher}</span>
                          <span className="t-caption muted clamp2">{lesson.teacherHeadline}</span>
                        </span>
                        <Icon name="chevron-right" size={20} color="var(--outline)" />
                      </Link>
                      <hr className="divider" />
                      <dl className="facts">
                        {facts.filter((f) => f.value).map((f) => (
                          <div key={f.label}>
                            <dt className="row t-label muted">
                              <Icon name={f.icon} size={18} color="var(--primary)" />
                              {f.label}
                            </dt>
                            <dd className="t-label bold">{f.value}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                    {open && lesson.kind === "single" ? (
                      <div className="row-wrap gap-lg">
                        {lesson.changeable ? (
                          <Button variant="link" label={t("lessonDetail", "reschedule")} to={`/book/${lesson.teacherId}?move=${lesson.id}`} />
                        ) : null}
                        <Button variant="link" className="quiet" label={t("lessonDetail", "cancel")} onClick={() => dialog.current?.showModal()} />
                      </div>
                    ) : null}
                    <dialog ref={dialog} className="dialog" aria-labelledby="cancel-title">
                      <h2 id="cancel-title" className="t-heading">{t("lessonDetail", "cancelTitle")}</h2>
                      <p className="t-body muted">{t("lessonDetail", lesson.changeable || lesson.status === "pending" ? "cancelFree" : "cancelLate")}</p>
                      {cancel.error ? <ErrorNote>{cancel.error.message}</ErrorNote> : null}
                      <div className="btn-row">
                        <Button variant="outlined" label={t("lessonDetail", "keep")} onClick={() => dialog.current?.close()} />
                        <Button
                          variant="danger"
                          busy={cancel.pending}
                          label={t("lessonDetail", "cancelYes")}
                          onClick={async () => {
                            const res = await cancel.run(lesson.id);
                            if (!res) return;
                            dialog.current?.close();
                            setNotice(t("lessonDetail", res.refunded ? "cancelledRefund" : "cancelledUsed"));
                            query.refetch();
                          }}
                        />
                      </div>
                    </dialog>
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
                          {lesson.status === "completed" ? (
                            <Button label={t("lessonDetail", "review")} to={`/review/${lesson.id}`} />
                          ) : !open ? (
                            <Button label={t("lessonDetail", "bookAgain")} to={`/book/${lesson.teacherId}`} />
                          ) : (
                            <Button
                              icon={lesson.joinable ? "videocam" : "lock-clock"}
                              label={t("lessonDetail", lesson.joinable ? "join" : lesson.status === "pending" ? "waiting" : "notYet")}
                              disabled={!lesson.joinable}
                              to={`/classroom/${lesson.id}`}
                            />
                          )}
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
