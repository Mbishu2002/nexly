import { useEffect, useState } from "react";
import { AppBar, Avatar, Button, Card, Chip, Empty, Icon, Loader, SectionHeader } from "../../components/ui";
import { api, type LearnerDetail, type LearnerNoteKind } from "../../lib/api";
import { MATERIAL_TYPES, pickFile, uploadFile } from "../../lib/files";
import { useMutation, useQuery } from "../../lib/hooks";
import { useI18n } from "../../lib/i18n";
import { Link } from "../../lib/router";
import type { ScreenProps } from "../../lib/screen";

/* A teacher's file on one learner: a private note, the lesson history and
 * a shortcut to the conversation. */
export default function Student({ params }: ScreenProps) {
  const { id } = params;
  const { t } = useI18n();
  const query = useQuery((o) => api.getLearner(id, o), [id]);
  return (
    <div className="screen">
      <AppBar title={query.data?.learner.name ?? ""} fallback="/roster" />
      <Loader query={query}>{(detail) => (detail ? <Body initial={detail} /> : <Empty icon="person-off">{t("student", "notFound")}</Empty>)}</Loader>
    </div>
  );
}

function Body({ initial }: { initial: LearnerDetail }) {
  const { t, locale } = useI18n();
  const [detail, setDetail] = useState(initial);
  const [note, setNote] = useState(initial.learner.note ?? "");
  const [kind, setKind] = useState<LearnerNoteKind>(initial.learner.noteKind === "goal" || initial.learner.noteKind === "info" ? initial.learner.noteKind : "text");
  const [saved, setSaved] = useState(false);
  const save = useMutation(api.saveLearnerNote);
  const [attaching, setAttaching] = useState<string | null>(null);
  const [attached, setAttached] = useState<string[]>([]);
  const [attachError, setAttachError] = useState<string | null>(null);

  useEffect(() => setDetail(initial), [initial]);

  // Share a file for one upcoming lesson; it shows under the learner's materials.
  const attachMaterial = async (lessonId: string) => {
    setAttachError(null);
    const file = await pickFile(MATERIAL_TYPES);
    if (!file) return;
    setAttaching(lessonId);
    try {
      const asset = await uploadFile("lesson_material", file);
      await api.addLessonMaterial({ lessonId, assetId: asset.id, label: file.name.replace(/\.[^.]+$/, "") }, { locale });
      setAttached((p) => [...p, lessonId]);
    } catch {
      setAttachError(lessonId);
    } finally {
      setAttaching(null);
    }
  };

  const l = detail.learner;
  const dirty = note.trim() !== (l.note ?? "").trim() || (note.trim() !== "" && kind !== (l.noteKind ?? "text"));
  const submit = async () => {
    const next = await save.run({ learnerId: l.id, body: note.trim(), kind });
    if (next) {
      setDetail(next);
      setSaved(true);
    }
  };

  const statusLabel: Record<string, string> = {
    completed: t("student", "statusCompleted"),
    confirmed: t("student", "statusConfirmed"),
    pending: t("student", "statusPending"),
    cancelled: t("student", "statusCancelled"),
  };
  const kinds: { id: LearnerNoteKind; label: string }[] = [
    { id: "text", label: t("student", "kindText") },
    { id: "goal", label: t("student", "kindGoal") },
    { id: "info", label: t("student", "kindInfo") },
  ];

  return (
    <div className="content">
      <div className="split">
        <div className="stack-lg">
          <Card className="row" >
            <Avatar name={l.name} size={60} />
            <span className="grow stack-sm" style={{ gap: 6 }}>
              <h1 className="t-title">
                {l.flag} {l.name}
              </h1>
              <span className="row-wrap">
                <Chip label={l.statusLabel} tone="primary" />
                <Chip label={`${t("student", "level")} ${detail.level}`} />
              </span>
              <span className="t-label muted">
                {detail.lessonsCompleted} {t("student", "completed")} · {detail.lessonsUpcoming} {t("student", "upcoming")}
              </span>
            </span>
          </Card>

          <section>
            <SectionHeader title={t("student", "historyTitle")} />
            <p className="t-caption muted" style={{ marginBottom: 8 }}>{t("student", "attachHint")}</p>
            {detail.lessons.length === 0 ? (
              <p className="t-label muted">{t("student", "noLessons")}</p>
            ) : (
              <Card className="list">
                {detail.lessons.map((row) => {
                  const upcoming = row.status === "confirmed" || row.status === "pending";
                  return (
                    <div key={row.id} className="list-row">
                      <Icon name="event" size={18} color="var(--on-surface-variant)" />
                      <span className="grow">
                        <span className="t-body clamp1" style={{ display: "block" }}>{row.topic}</span>
                        <span className="t-caption muted">
                          {row.date} · {row.time}
                        </span>
                      </span>
                      <Chip label={statusLabel[row.status] ?? row.status} tone={row.status === "completed" ? "tertiary" : "neutral"} />
                      {upcoming ? (
                        <Link to={`/teacher-library?lessonId=${encodeURIComponent(row.id)}`} className="icon-btn" aria-label={t("teacherLibrary", "pickTitle")}>
                          <Icon name="library-books" size={20} color="var(--primary)" />
                        </Link>
                      ) : null}
                      {upcoming ? (
                        <button type="button" className="icon-btn" disabled={attaching !== null} onClick={() => attachMaterial(row.id)} aria-label={t("student", "attachMaterial")}>
                          <Icon
                            name={attaching === row.id ? "hourglass-top" : attached.includes(row.id) ? "check-circle" : attachError === row.id ? "error-outline" : "attach-file"}
                            size={20}
                            color={attachError === row.id ? "var(--error)" : "var(--primary)"}
                          />
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </Card>
            )}
          </section>
        </div>

        <aside className="aside-sticky">
          {detail.threadId ? <Button full icon="chat" label={t("student", "message")} to={`/chat/${detail.threadId}`} /> : null}
          <Card className="stack">
            <h2 className="t-subheading">{t("student", "noteTitle")}</h2>
            <p className="t-caption muted">{t("student", "noteLead")}</p>
            <div className="row-wrap">
              {kinds.map((k) => (
                <Chip
                  key={k.id}
                  label={k.label}
                  selected={kind === k.id}
                  onClick={() => {
                    setKind(k.id);
                    setSaved(false);
                  }}
                />
              ))}
            </div>
            <label>
              <span className="sr">{t("student", "noteTitle")}</span>
              <textarea
                className="textarea"
                rows={5}
                maxLength={4000}
                value={note}
                placeholder={t("student", "notePlaceholder")}
                onChange={(e) => {
                  setNote(e.target.value);
                  setSaved(false);
                }}
              />
            </label>
            <div>
              <Button busy={save.pending} disabled={!dirty} label={saved ? t("settings", "saved") : t("student", "saveNote")} icon={saved ? "check" : "save"} onClick={submit} />
            </div>
            {save.error ? <p className="error-text" role="alert">{t("settings", "saveError")}</p> : null}
          </Card>
        </aside>
      </div>
    </div>
  );
}
