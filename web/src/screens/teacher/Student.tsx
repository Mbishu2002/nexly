import { useEffect, useState } from "react";
import { dateWords, shortDate } from "@shared/dates";
import { errorText } from "@shared/errors";
import { AppBar, Avatar, Button, Chip, ConfirmDialog, Empty, ErrorNote, Loader, Row, Section, Status } from "../../components/ui";
import { api, type LearnerDetail, type LearnerLessonRow, type LearnerNoteKind } from "../../lib/api";
import { useMutation, useQuery } from "../../lib/hooks";
import { useI18n } from "../../lib/i18n";
import type { ScreenProps } from "../../lib/screen";

/* What a teacher keeps on one learner: lessons to come and past, a private
 * note, and the way to the conversation. */
export default function Student({ params }: ScreenProps) {
  const { id } = params;
  const { t } = useI18n();
  const query = useQuery((o) => api.getLearner(id, o), [id]);
  return (
    <div className="screen">
      <AppBar title="" fallback="/roster" />
      <Loader query={query} skeleton="detail" page>
        {(detail) => (detail ? <Body detail={detail} onChange={query.refetch} /> : <Empty icon="person-off">{t("student", "notFound")}</Empty>)}
      </Loader>
    </div>
  );
}

function Body({ detail, onChange }: { detail: LearnerDetail; onChange: () => void }) {
  const { t, fill, locale } = useI18n();
  const l = detail.learner;
  const [cancelling, setCancelling] = useState<LearnerLessonRow | null>(null);
  const cancel = useMutation(api.teacherCancelLesson);
  const coming = detail.lessons.filter((x) => x.status === "confirmed" || x.status === "pending");
  const past = detail.lessons.filter((x) => !coming.includes(x));

  return (
    <div className="content">
      <div className="split">
        <div className="sections">
          <header className="profile-head">
            <Avatar name={l.name} uri={l.avatar ?? undefined} size={88} />
            <div className="grow stack-sm">
              <h1 className="t-title">{l.name}</h1>
              <p className="t-body muted">
                {t("student", "level")} {detail.level} · {detail.lessonsCompleted} {t("student", "completed")}
              </p>
              {detail.threadId ? <Button variant="link" className="self-start" label={t("student", "message")} to={`/chat/${detail.threadId}`} /> : null}
            </div>
          </header>

          {coming.length ? (
            <Section title={t("student", "comingTitle")}>
              {coming.map((x) => (
                <div key={x.id} className="agenda-row flush">
                  <span className="stack-sm gap-2xs">
                    <span className="t-subheading">{x.topic}</span>
                    <span className="t-label muted">
                      {shortDate(x.date, locale)}, {x.time}
                    </span>
                    {x.status === "pending" ? <Status tone="soon" label={t("student", "statusPending")} /> : null}
                  </span>
                  <span className="row gap-lg">
                    <Button variant="link" label={t("student", "attachMaterial")} to={`/teacher-library?lessonId=${encodeURIComponent(x.id)}`} />
                    <Button variant="link" className="quiet" label={t("common", "cancel")} onClick={() => setCancelling(x)} />
                  </span>
                </div>
              ))}
            </Section>
          ) : null}

          <Section title={t("student", "historyTitle")}>
            {past.length === 0 ? <p className="t-body muted">{t("student", "noLessons")}</p> : null}
            {past.map((x) => (
              <Row
                key={x.id}
                title={x.topic}
                meta={`${dateWords(x.date, locale)}, ${x.time}`}
                trailing={x.status === "cancelled" ? <Status tone="neutral" label={t("student", "statusCancelled")} /> : <span />}
              />
            ))}
          </Section>
        </div>

        <aside className="aside-sticky">
          <Note detail={detail} onSaved={onChange} />
        </aside>
      </div>

      <ConfirmDialog
        open={cancelling !== null}
        title={t("teacherSchedule", "cancelTitle")}
        body={fill(t("teacherSchedule", "cancelBody"), { name: l.name })}
        confirm={t("teacherSchedule", "cancelYes")}
        keep={t("teacherSchedule", "cancelKeep")}
        busy={cancel.pending}
        error={cancel.error ? errorText(cancel.error, locale) : null}
        onClose={() => setCancelling(null)}
        onConfirm={async () => {
          if (!(await cancel.run(cancelling!.id))) return;
          setCancelling(null);
          onChange();
        }}
      />
    </div>
  );
}

const KINDS = [
  { id: "text", label: "kindText" },
  { id: "goal", label: "kindGoal" },
  { id: "info", label: "kindInfo" },
] as const;

function Note({ detail, onSaved }: { detail: LearnerDetail; onSaved: () => void }) {
  const { t, locale } = useI18n();
  const { id, note: savedNote = "", noteKind } = detail.learner;
  const savedKind: LearnerNoteKind = noteKind === "goal" || noteKind === "info" ? noteKind : "text";
  const [note, setNote] = useState(savedNote);
  const [kind, setKind] = useState<LearnerNoteKind>(savedKind);
  const save = useMutation(api.saveLearnerNote);
  useEffect(() => {
    setNote(savedNote);
    setKind(savedKind);
  }, [savedNote, savedKind]);
  const changed = note.trim() !== savedNote.trim() || (note.trim() !== "" && kind !== savedKind);

  return (
    <section className="stack">
      <div>
        <h2 className="t-heading">{t("student", "noteTitle")}</h2>
        <p className="t-label muted">{t("student", "noteLead")}</p>
      </div>
      <div className="row-wrap gap-sm">
        {KINDS.map((k) => (
          <Chip key={k.id} label={t("student", k.label)} selected={kind === k.id} onClick={() => setKind(k.id)} />
        ))}
      </div>
      <label>
        <span className="sr">{t("student", "noteTitle")}</span>
        <textarea className="textarea" rows={5} maxLength={4000} value={note} placeholder={t("student", "notePlaceholder")} onChange={(e) => setNote(e.target.value)} />
      </label>
      {save.error ? <ErrorNote>{errorText(save.error, locale)}</ErrorNote> : null}
      {changed ? (
        <Button
          className="self-start"
          busy={save.pending}
          label={t("student", "saveNote")}
          onClick={async () => {
            if (await save.run({ learnerId: id, body: note.trim(), kind })) onSaved();
          }}
        />
      ) : null}
    </section>
  );
}
