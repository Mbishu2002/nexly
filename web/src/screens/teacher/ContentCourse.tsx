/* One course, as its teacher writes it: what it is, its lessons and their
 * videos, and its listening quiz. Every change returns the refreshed list. */

import { useEffect, useRef, useState } from "react";
import { errorText } from "@shared/errors";
import { ClipPlayer } from "../../components/ClipPlayer";
import { MoreMenu } from "../../components/MoreMenu";
import { AppBar, Button, Callout, ConfirmDialog, Empty, ErrorNote, Icon, Loader, Section, Status } from "../../components/ui";
import {
  api,
  type ContentCourse,
  type ContentQuestion,
  type ContentQuiz,
  type CoursePatch,
  type Onboarding,
  type QuizQuestionInput,
  type RequestOptions,
  type TeacherContent,
} from "../../lib/api";
import { AUDIO_TYPES, pickFile, uploadFile, VIDEO_TYPES } from "../../lib/files";
import { useQuery } from "../../lib/hooks";
import { useI18n } from "../../lib/i18n";
import { back } from "../../lib/router";
import type { ScreenProps } from "../../lib/screen";

type Run = (key: string, work: (o: RequestOptions) => Promise<TeacherContent>) => Promise<boolean>;
type Confirm = (title: string, onYes: () => void) => void;

export default function ContentCoursePage({ params }: ScreenProps) {
  const { t, locale } = useI18n();
  const query = useQuery(async (o) => {
    const [content, options] = await Promise.all([api.getTeacherContent(o), api.getOnboarding(o)]);
    return { content, options };
  });
  const [changed, setChanged] = useState<TeacherContent | null>(null);
  // One change at a time, keyed by what it is about.
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<{ title: string; onYes: () => void } | null>(null);

  const run: Run = async (key, work) => {
    setError(null);
    setBusy(key);
    try {
      setChanged(await work({ locale }));
      return true;
    } catch (e) {
      setError(errorText(e, locale));
      return false;
    } finally {
      setBusy(null);
    }
  };
  const confirm: Confirm = (title, onYes) => setConfirming({ title, onYes });

  return (
    <div className="screen">
      <AppBar title="" fallback="/teacher-content" />
      <Loader query={query} skeleton="detail" page>
        {({ content: loaded, options }) => {
          const content = changed ?? loaded;
          const course = content.courses.find((c) => c.id === params.id);
          if (!course) return <Empty icon="video-library">{t("teacherContent", "notFound")}</Empty>;
          const quiz = content.quizzes.find((q) => q.id === course.quizId);
          return (
            <div className="content">
              <div className="split">
                <div className="sections">
                  <Details course={course} options={options} busy={busy} run={run} />
                  {error ? <ErrorNote>{error}</ErrorNote> : null}
                  <Lessons course={course} busy={busy} run={run} confirm={confirm} />
                  <Quiz course={course} quiz={quiz} busy={busy} run={run} confirm={confirm} onError={setError} />
                </div>
                <aside className="aside-sticky">
                  <Publish course={course} busy={busy} run={run} />
                  {course.enrolled === 0 ? (
                    <Button
                      variant="link"
                      className="danger self-start"
                      disabled={busy !== null}
                      label={t("teacherContent", "deleteCourse")}
                      onClick={() =>
                        confirm(course.title, async () => {
                          setBusy("delete");
                          try {
                            await api.deleteCourse(course.id, { locale });
                            back("/teacher-content");
                          } catch (e) {
                            setError(errorText(e, locale));
                          } finally {
                            setBusy(null);
                          }
                        })
                      }
                    />
                  ) : null}
                </aside>
              </div>
            </div>
          );
        }}
      </Loader>
      <ConfirmDialog
        open={confirming !== null}
        title={confirming?.title ?? ""}
        body={t("teacherContent", "confirmBody")}
        confirm={t("teacherContent", "delete")}
        keep={t("common", "cancel")}
        onClose={() => setConfirming(null)}
        onConfirm={() => {
          confirming?.onYes();
          setConfirming(null);
        }}
      />
    </div>
  );
}

function Details({ course: c, options, busy, run }: { course: ContentCourse; options: Onboarding; busy: string | null; run: Run }) {
  const { t } = useI18n();
  const [form, setForm] = useState<Required<Omit<CoursePatch, "published">> | null>(null);
  const language = options.languages.find((l) => l.slug === c.language)?.name;

  if (!form) {
    return (
      <header className="stack-sm items-start">
        <h1 className="t-title">{c.title}</h1>
        <p className="t-body muted">{[language, c.level, `${c.minutes} min`].filter(Boolean).join(" · ")}</p>
        {c.description ? <p className="t-body measure">{c.description}</p> : null}
        <Button
          variant="link"
          label={t("teacherContent", "editDetails")}
          onClick={() => setForm({ title: c.title, description: c.description, language: c.language, level: c.level, minutes: c.minutes })}
        />
      </header>
    );
  }
  const set = (patch: Partial<typeof form>) => setForm({ ...form, ...patch });
  return (
    <form
      className="stack-form measure"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await run("details", (o) => api.updateCourse({ courseId: c.id, patch: { ...form, title: form.title.trim() } }, o))) setForm(null);
      }}
    >
      <label className="field">
        <span className="label">{t("teacherContent", "courseTitle")}</span>
        <input className="input" required maxLength={200} value={form.title} onChange={(e) => set({ title: e.target.value })} />
      </label>
      <label className="field">
        <span className="label">{t("teacherContent", "description")}</span>
        <textarea className="textarea" rows={4} maxLength={2000} value={form.description} onChange={(e) => set({ description: e.target.value })} />
      </label>
      <div className="fields-row">
        <label className="field">
          <span className="label">{t("lessons", "languageLabel")}</span>
          <select className="select" value={form.language} onChange={(e) => set({ language: e.target.value })}>
            <option value="">{t("teacherContent", "noLanguage")}</option>
            {options.languages.map((l) => (
              <option key={l.slug} value={l.slug}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="label">{t("lessonDetail", "level")}</span>
          <select className="select" value={form.level} onChange={(e) => set({ level: e.target.value })}>
            {options.levels.some((l) => l.code === form.level) ? null : <option>{form.level}</option>}
            {options.levels.map((l) => (
              <option key={l.code} value={l.code}>
                {l.code} · {l.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="row gap-xl">
        <Button type="submit" busy={busy === "details"} disabled={busy !== null || !form.title.trim()} label={t("common", "save")} />
        <Button variant="link" className="quiet" label={t("common", "cancel")} onClick={() => setForm(null)} />
      </div>
    </form>
  );
}

function Publish({ course: c, busy, run }: { course: ContentCourse; busy: string | null; run: Run }) {
  const { t, fill } = useI18n();
  const ready = c.lessons.some((l) => l.assetId);
  const set = (published: boolean) => run("publish", (o) => api.updateCourse({ courseId: c.id, patch: { published } }, o));
  return (
    <section className="stack items-start">
      <div className="stack-sm">
        <Status tone={c.published ? "good" : "neutral"} label={t("teacherContent", c.published ? "published" : "draft")} />
        <p className="t-label muted">
          {c.published
            ? c.enrolled
              ? c.enrolled === 1
                ? t("teacherContent", "oneLearner")
                : fill(t("teacherContent", "learnerCount"), { n: c.enrolled })
              : t("teacherContent", "publishedHint")
            : t("teacherContent", ready ? "draftHint" : "needsVideo")}
        </p>
      </div>
      {c.published ? (
        <Button variant="link" className="quiet" busy={busy === "publish"} disabled={busy !== null} label={t("teacherContent", "unpublish")} onClick={() => set(false)} />
      ) : (
        <Button busy={busy === "publish"} disabled={busy !== null || !ready} label={t("teacherContent", "publish")} onClick={() => set(true)} />
      )}
    </section>
  );
}

function Lessons({ course, busy, run, confirm }: { course: ContentCourse; busy: string | null; run: Run; confirm: Confirm }) {
  const { t } = useI18n();
  const [editing, setEditing] = useState<string | null>(null);

  const upload = async (lessonId: string) => {
    const file = await pickFile(VIDEO_TYPES);
    if (!file) return;
    await run(lessonId, async (o) => {
      const asset = await uploadFile("course_lesson", file);
      return api.attachCourseLessonVideo({ lessonId, assetId: asset.id }, o);
    });
  };

  return (
    <Section title={t("teacherContent", "lessons")}>
      {course.lessons.map((l) =>
        editing === l.id ? (
          <TitleForm
            key={l.id}
            initial={l.title}
            label={t("teacherContent", "newLessonPlaceholder")}
            cta={t("common", "save")}
            busy={busy === l.id}
            onSave={(title) => run(l.id, (o) => api.updateCourseLesson({ lessonId: l.id, patch: { title } }, o))}
            onClose={() => setEditing(null)}
          />
        ) : (
          <div key={l.id} className="slot-row">
            <span className="t-subheading muted num row-num">{l.position}</span>
            <span className="grow">
              <span className="t-subheading block">{l.title}</span>
              <span className="t-label muted">{l.assetId ? `${l.minutes} min` : t("teacherContent", "noVideo")}</span>
            </span>
            {busy === l.id ? (
              <span className="row t-label muted" role="status">
                <span className="spinner spinner-sm" aria-hidden="true" />
                {t("teacherContent", "uploading")}
              </span>
            ) : l.assetId ? null : (
              <Button variant="link" disabled={busy !== null} label={t("teacherContent", "uploadVideo")} onClick={() => upload(l.id)} />
            )}
            <MoreMenu
              label={`${t("common", "more")}: ${l.title}`}
              items={[
                { icon: "edit", label: t("teacherContent", "rename"), onClick: () => setEditing(l.id) },
                ...(l.assetId ? [{ icon: "sync", label: t("teacherContent", "replaceVideo"), onClick: () => void upload(l.id) }] : []),
                ...(course.enrolled === 0
                  ? [
                      {
                        icon: "delete-outline",
                        label: t("teacherContent", "delete"),
                        danger: true,
                        onClick: () => confirm(l.title, () => void run(l.id, (o) => api.deleteCourseLesson(l.id, o))),
                      },
                    ]
                  : []),
              ]}
            />
          </div>
        ),
      )}
      {editing === "new" ? (
        <TitleForm
          label={t("teacherContent", "newLessonPlaceholder")}
          cta={t("teacherContent", "add")}
          busy={busy === "new-lesson"}
          onSave={(title) => run("new-lesson", (o) => api.addCourseLesson({ courseId: course.id, title }, o))}
          onClose={() => setEditing(null)}
        />
      ) : (
        <Button variant="link" disabled={busy !== null} label={t("teacherContent", "addLesson")} onClick={() => setEditing("new")} />
      )}
    </Section>
  );
}

/** One title, saved in place. */
function TitleForm({
  initial = "",
  label,
  cta,
  busy,
  onSave,
  onClose,
}: {
  initial?: string;
  label: string;
  cta: string;
  busy: boolean;
  onSave: (title: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [title, setTitle] = useState(initial);
  return (
    <form
      className="stack-form measure title-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (title.trim() && (await onSave(title.trim()))) onClose();
      }}
    >
      <label className="field">
        <span className="label">{label}</span>
        <input className="input" autoFocus maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <div className="row gap-xl">
        <Button type="submit" variant="link" busy={busy} disabled={!title.trim()} label={cta} />
        <Button variant="link" className="quiet" label={t("common", "cancel")} onClick={onClose} />
      </div>
    </form>
  );
}

/** The recorder format, and the type it is stored as. Chrome only records
 *  WebM/Opus, which the backend doesn't list; it goes up as audio/ogg (the
 *  same Opus codec), as the app does on web, and browsers play it either way. */
function recorderFormat(): { mime: string; stored: string; ext: string } | null {
  if (typeof MediaRecorder === "undefined") return null;
  const options = [
    { mime: "audio/mp4", stored: "audio/mp4", ext: "m4a" },
    { mime: "audio/ogg;codecs=opus", stored: "audio/ogg", ext: "ogg" },
    { mime: "audio/webm;codecs=opus", stored: "audio/ogg", ext: "ogg" },
    { mime: "audio/webm", stored: "audio/ogg", ext: "ogg" },
  ];
  return options.find((o) => MediaRecorder.isTypeSupported(o.mime)) ?? null;
}

type Recording = { questionId: string; recorder: MediaRecorder; stream: MediaStream };

function Quiz({
  course,
  quiz,
  busy,
  run,
  confirm,
  onError,
}: {
  course: ContentCourse;
  quiz: ContentQuiz | undefined;
  busy: string | null;
  run: Run;
  confirm: Confirm;
  onError: (message: string | null) => void;
}) {
  const { t } = useI18n();
  const [writing, setWriting] = useState(false);
  const [recording, setRecording] = useState<Recording | null>(null);

  // Release the microphone if the page is left mid-recording.
  const live = useRef<Recording | null>(null);
  live.current = recording;
  useEffect(
    () => () => {
      const r = live.current;
      if (!r) return;
      r.recorder.onstop = null;
      if (r.recorder.state !== "inactive") r.recorder.stop();
      r.stream.getTracks().forEach((tr) => tr.stop());
    },
    [],
  );

  if (!quiz) {
    return (
      <Section title={t("teacherContent", "quiz")}>
        <p className="t-body muted">{t("teacherContent", "quizLead")}</p>
        <Button
          variant="link"
          busy={busy === "quiz"}
          disabled={busy !== null}
          label={t("teacherContent", "addQuiz")}
          onClick={() => run("quiz", (o) => api.createQuiz({ courseId: course.id, title: course.title }, o))}
        />
      </Section>
    );
  }

  const attach = (questionId: string, file: File) =>
    run(questionId, async (o) => {
      const asset = await uploadFile("quiz_audio", file);
      return api.attachQuestionAudio({ quizId: quiz.id, questionId, assetId: asset.id }, o);
    });
  const pick = async (questionId: string) => {
    const file = await pickFile(AUDIO_TYPES);
    if (file) await attach(questionId, file);
  };
  const record = async (questionId: string) => {
    onError(null);
    const format = recorderFormat();
    if (!format || !navigator.mediaDevices?.getUserMedia) {
      onError(t("teacherContent", "error"));
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      onError(t("teacherContent", "micDenied"));
      return;
    }
    const recorder = new MediaRecorder(stream, { mimeType: format.mime });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    recorder.onstop = () => {
      stream.getTracks().forEach((tr) => tr.stop());
      if (chunks.length) void attach(questionId, new File(chunks, `question-${questionId}.${format.ext}`, { type: format.stored }));
    };
    recorder.start();
    setRecording({ questionId, recorder, stream });
  };
  const stop = () => {
    const r = recording;
    setRecording(null);
    if (r && r.recorder.state !== "inactive") r.recorder.stop();
  };
  const silent = quiz.questions.filter((q) => !q.audioAssetId).length;

  return (
    <Section
      title={t("teacherContent", "quiz")}
      action={
        <MoreMenu
          label={`${t("common", "more")}: ${t("teacherContent", "quiz")}`}
          items={[
            {
              icon: "delete-outline",
              label: t("teacherContent", "deleteQuiz"),
              danger: true,
              onClick: () => confirm(t("teacherContent", "deleteQuiz"), () => void run("quiz", (o) => api.deleteQuiz(quiz.id, o))),
            },
          ]}
        />
      }
    >
      <div className="stack-lg">
        {silent ? (
          <Callout icon="mic-none">{t("teacherContent", "needsClips")}</Callout>
        ) : quiz.questions.length === 0 ? (
          <p className="t-body muted">{t("teacherContent", "quizLead")}</p>
        ) : null}
        {quiz.questions.map((q) => (
          <Question
            key={q.id}
            question={q}
            busy={busy === q.id}
            locked={busy !== null || (recording !== null && recording.questionId !== q.id)}
            recording={recording?.questionId === q.id}
            onRecord={() => record(q.id)}
            onStop={stop}
            onPick={() => pick(q.id)}
            onDelete={() => confirm(q.prompt, () => void run(q.id, (o) => api.deleteQuizQuestion({ quizId: quiz.id, questionId: q.id }, o)))}
          />
        ))}
        {writing ? (
          <QuestionForm
            busy={busy === "new-question"}
            onAdd={(question) => run("new-question", (o) => api.addQuizQuestion({ quizId: quiz.id, question }, o))}
            onClose={() => setWriting(false)}
          />
        ) : (
          <Button variant="link" className="self-start" disabled={busy !== null} label={t("teacherContent", "addQuestion")} onClick={() => setWriting(true)} />
        )}
      </div>
    </Section>
  );
}

function Question({
  question: q,
  busy,
  locked,
  recording,
  onRecord,
  onStop,
  onPick,
  onDelete,
}: {
  question: ContentQuestion;
  busy: boolean;
  locked: boolean;
  recording: boolean;
  onRecord: () => void;
  onStop: () => void;
  onPick: () => void;
  onDelete: () => void;
}) {
  const { t } = useI18n();
  return (
    <article className="stack measure">
      <div className="row-top">
        <div className="grow stack-sm">
          <h3 className="t-subheading">{q.prompt}</h3>
          <ol className="answer-keys t-body">
            {q.options.map((word, i) => {
              const key = "ABCD"[i];
              const right = key === q.correct;
              return (
                <li key={key} className={right ? "c-tertiary semibold" : "muted"}>
                  {key}. {word}
                  {right ? <Icon name="check" size={18} label={t("teacherContent", "rightAnswer")} /> : null}
                </li>
              );
            })}
          </ol>
        </div>
        <MoreMenu
          label={`${t("common", "more")}: ${q.prompt}`}
          items={
            locked || recording
              ? []
              : [
                  ...(q.audioAssetId
                    ? [
                        { icon: "mic", label: t("teacherContent", "recordAgain"), onClick: onRecord },
                        { icon: "upload-file", label: t("teacherContent", "pickFile"), onClick: onPick },
                      ]
                    : []),
                  { icon: "delete-outline", label: t("teacherContent", "delete"), danger: true, onClick: onDelete },
                ]
          }
        />
      </div>
      {busy ? (
        <span className="row t-label muted" role="status">
          <span className="spinner spinner-sm" aria-hidden="true" />
          {t("teacherContent", "uploading")}
        </span>
      ) : recording ? (
        <span className="row gap-lg">
          <Status tone="error" label={t("teacherContent", "recording")} />
          <Button size="sm" icon="stop" label={t("teacherContent", "stop")} onClick={onStop} />
        </span>
      ) : q.audioAssetId ? (
        <ClipPlayer assetId={q.audioAssetId} caption={t("teacherContent", "clip")} />
      ) : (
        <span className="row gap-xl">
          <Button variant="link" disabled={locked} label={t("teacherContent", "record")} onClick={onRecord} />
          <Button variant="link" className="quiet" disabled={locked} label={t("teacherContent", "pickFile")} onClick={onPick} />
        </span>
      )}
    </article>
  );
}

/** A listening question: a prompt, 2 to 4 answers, the right one, and an
 *  explanation shown after answering. Its clip is recorded afterwards. */
function QuestionForm({ busy, onAdd, onClose }: { busy: boolean; onAdd: (q: QuizQuestionInput) => Promise<boolean>; onClose: () => void }) {
  const { t } = useI18n();
  const [prompt, setPrompt] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [correct, setCorrect] = useState(0);
  const [explanation, setExplanation] = useState("");
  const words = options.map((o) => o.trim());
  const valid = prompt.trim() !== "" && words.every(Boolean);

  return (
    <form
      className="stack-form measure"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!valid || busy) return;
        const ok = await onAdd({ prompt: prompt.trim(), options: words.map((word) => ({ word })), correct, explanation: explanation.trim() });
        if (ok) onClose();
      }}
    >
      <label className="field">
        <span className="label">{t("teacherContent", "prompt")}</span>
        <input className="input" autoFocus maxLength={200} value={prompt} placeholder={t("teacherContent", "promptPlaceholder")} onChange={(e) => setPrompt(e.target.value)} />
      </label>
      <fieldset className="plain-fieldset stack gap-sm">
        <legend className="label">{t("teacherContent", "optionsHint")}</legend>
        {options.map((value, i) => {
          const name = `${t("teacherContent", "option")} ${"ABCD"[i]}`;
          return (
            <div key={i} className="row gap-md">
              <input type="radio" name="correct" className="radio-input" checked={correct === i} onChange={() => setCorrect(i)} aria-label={`${t("teacherContent", "rightAnswer")}: ${name}`} />
              <input
                className="input grow"
                maxLength={80}
                value={value}
                placeholder={name}
                aria-label={name}
                onChange={(e) => setOptions((prev) => prev.map((o, j) => (j === i ? e.target.value : o)))}
              />
              {options.length > 2 ? (
                <button
                  type="button"
                  className="icon-btn muted"
                  aria-label={`${t("common", "remove")} · ${name}`}
                  onClick={() => {
                    setOptions((prev) => prev.filter((_, j) => j !== i));
                    setCorrect((c) => (c === i ? 0 : c > i ? c - 1 : c));
                  }}
                >
                  <Icon name="close" size={20} />
                </button>
              ) : null}
            </div>
          );
        })}
        {options.length < 4 ? <Button variant="link" className="self-start" label={t("teacherContent", "addOption")} onClick={() => setOptions((prev) => [...prev, ""])} /> : null}
      </fieldset>
      <label className="field">
        <span className="label">{t("teacherContent", "explanationPlaceholder")}</span>
        <textarea className="textarea" rows={3} maxLength={600} value={explanation} onChange={(e) => setExplanation(e.target.value)} />
      </label>
      <div className="row gap-xl">
        <Button type="submit" busy={busy} disabled={!valid} label={t("teacherContent", "saveQuestion")} />
        <Button variant="link" className="quiet" label={t("common", "cancel")} onClick={onClose} />
      </div>
    </form>
  );
}
