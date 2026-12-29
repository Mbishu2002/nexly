import { useState } from "react";
import { zoneLabel } from "@shared/dates";
import { errorText } from "@shared/errors";
import { AppBar, Avatar, Button, Callout, ConfirmDialog, Empty, ErrorNote, Icon, Loader, Row, Section, Status } from "../components/ui";
import { api } from "../lib/api";
import { useOpenChat } from "../lib/chat";
import { openAsset } from "../lib/files";
import { useMutation, useQuery, useWide } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import type { ScreenProps } from "../lib/screen";

export default function LessonDetail({ params }: ScreenProps) {
  const { id } = params;
  const { t, fill, locale } = useI18n();
  const wide = useWide();
  const query = useQuery((o) => api.getLesson(id, o), [id]);
  const cancel = useMutation((lessonId: string) => api.cancelLesson(lessonId));
  const chat = useOpenChat();
  const [asking, setAsking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <div className="screen">
      <Loader query={query} skeleton="detail" page bar={<AppBar title="" fallback="/lessons" />}>
        {(lesson) => {
          if (!lesson) {
            return (
              <>
                <AppBar title="" fallback="/lessons" />
                <Empty icon="event-busy">{t("lessonDetail", "notFound")}</Empty>
              </>
            );
          }
          // Over: finished, cancelled, or past without either being recorded.
          const open = (lesson.status === "confirmed" || lesson.status === "pending") && (lesson.joinable || lesson.countdown !== "");
          const primary = lesson.joinable
            ? { label: t("lessonDetail", "join"), icon: "videocam", to: `/classroom/${lesson.id}` }
            : lesson.status === "completed"
              ? { label: t("lessonDetail", "review"), icon: undefined, to: `/review/${lesson.id}` }
              : !open
                ? { label: t("lessonDetail", "bookAgain"), icon: undefined, to: `/book/${lesson.teacherId}` }
                : null;
          const facts = [
            { label: t("lessonDetail", "format"), value: lesson.lessonType },
            { label: t("lessons", "languageLabel"), value: lesson.language },
            { label: t("lessonDetail", "level"), value: lesson.level },
          ].filter((f) => f.value);

          return (
            <>
              <AppBar title="" fallback="/lessons" />
              <div className="content">
                <div className="split">
                  <div className="sections">
                    <header className="stack">
                      <h1 className="t-title">{lesson.topic}</h1>
                      <p className="t-body">
                        <strong>{fill(t("lessonDetail", "timeRange"), { date: lesson.date, from: lesson.time, to: lesson.endTime })}</strong>{" "}
                        <span className="muted">
                          · {lesson.duration} min · {zoneLabel(lesson.tz)}
                        </span>
                      </p>
                      {lesson.status === "pending" ? <Status label={t("lessonDetail", "waiting")} tone="soon" /> : null}
                      {lesson.status === "cancelled" ? <Status label={lesson.statusLabel} tone="neutral" /> : null}
                      <Row
                        to={`/teacher/${lesson.teacherId}`}
                        lead={<Avatar name={lesson.teacher} uri={lesson.avatar} size={56} />}
                        title={lesson.teacher}
                        meta={lesson.teacherHeadline}
                      />
                      <div className="row-wrap gap-lg">
                        {primary ? <Button full={!wide} label={primary.label} icon={primary.icon} to={primary.to} /> : null}
                        {!primary && open ? (
                          <span className="t-label muted">
                            {lesson.countdown}. {t("lessonDetail", lesson.status === "pending" ? "waitingHint" : "notYet")}
                          </span>
                        ) : null}
                        <Button variant="link" busy={chat.busy} label={t("lessonDetail", "message")} onClick={() => chat.open(lesson.teacherId)} />
                      </div>
                      {chat.error ? <ErrorNote>{chat.error}</ErrorNote> : null}
                      {notice ? (
                        <Callout icon="check-circle" tone="good">
                          {notice}
                        </Callout>
                      ) : null}
                    </header>

                    {lesson.objectives.length ? (
                      <Section title={t("lessonDetail", "objectives")}>
                        <ul className="bullets t-body">
                          {lesson.objectives.map((o) => (
                            <li key={o}>{o}</li>
                          ))}
                        </ul>
                      </Section>
                    ) : null}

                    {lesson.materials.length ? (
                      <Section title={t("lessonDetail", "materials")}>
                        {lesson.materials.map((m) => (
                          <Row
                            key={m.id}
                            onClick={m.assetId ? () => void openAsset(m.assetId!).catch(() => {}) : undefined}
                            title={m.label}
                            meta={m.meta}
                            trailing={m.assetId ? <Icon name="file-download" size={22} color="var(--primary)" /> : <span className="t-label muted">{t("course", "notUploaded")}</span>}
                          />
                        ))}
                      </Section>
                    ) : null}

                    {lesson.teacherNote ? (
                      <Section title={t("lessonDetail", "noteTitle")}>
                        <p className="t-body measure">{lesson.teacherNote}</p>
                      </Section>
                    ) : null}
                  </div>

                  <aside className="aside-sticky">
                    {facts.length ? (
                      <Section title={t("lessonDetail", "details")}>
                        <dl className="facts">
                          {facts.map((f) => (
                            <div key={f.label}>
                              <dt className="t-label muted">{f.label}</dt>
                              <dd className="t-label semibold">{f.value}</dd>
                            </div>
                          ))}
                        </dl>
                      </Section>
                    ) : null}
                    {open ? (
                      <Section title={t("lessonDetail", "policyTitle")}>
                        <p className="t-label muted">{lesson.policy}</p>
                        {lesson.kind === "single" ? (
                          <div className="row-wrap gap-lg">
                            {lesson.changeable ? (
                              <Button variant="link" label={t("lessonDetail", "reschedule")} to={`/book/${lesson.teacherId}?move=${lesson.id}`} />
                            ) : null}
                            <Button variant="link" className="quiet" label={t("lessonDetail", "cancel")} onClick={() => setAsking(true)} />
                          </div>
                        ) : (
                          <Button variant="link" className="quiet" label={t("groups", "leaveYes")} to="/groups" />
                        )}
                      </Section>
                    ) : null}
                    <Button variant="link" className="quiet self-start" label={t("report", "entry")} to={`/report/${lesson.id}`} />
                  </aside>
                </div>
              </div>
              <ConfirmDialog
                open={asking}
                title={t("lessonDetail", "cancelTitle")}
                body={t("lessonDetail", lesson.changeable || lesson.status === "pending" ? "cancelFree" : "cancelLate")}
                confirm={t("lessonDetail", "cancelYes")}
                keep={t("lessonDetail", "keep")}
                busy={cancel.pending}
                error={cancel.error ? errorText(cancel.error, locale) : null}
                onClose={() => setAsking(false)}
                onConfirm={async () => {
                  const res = await cancel.run(lesson.id);
                  if (!res) return;
                  setAsking(false);
                  setNotice(t("lessonDetail", res.refunded ? "cancelledRefund" : "cancelledUsed"));
                  query.refetch();
                }}
              />
            </>
          );
        }}
      </Loader>
    </div>
  );
}
