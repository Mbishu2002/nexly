/* The teacher's recorded content, and where it is authored.
 *
 * Create a course (a draft), add lessons, give each a video, optionally add a
 * quiz and write its questions, then publish. Quiz questions take a clip
 * recorded in the browser (or an audio file). Each upload goes straight to
 * storage, then is attached to its lesson or question, and every change
 * returns the refreshed list. */

import { useEffect, useRef, useState } from "react";
import { ClipPlayer } from "../../components/ClipPlayer";
import { AppBar, Button, Card, Chip, Icon, Loader, SectionHeader } from "../../components/ui";
import { api, ApiError, type ContentQuestion, type QuizQuestionInput, type TeacherContent } from "../../lib/api";
import { pickFile, uploadFile } from "../../lib/files";
import { useQuery } from "../../lib/hooks";
import { useI18n } from "../../lib/i18n";

/** Mirrors the backend's allow-lists (app/services/storage.py). */
const VIDEO_TYPES = "video/mp4,video/quicktime,video/webm";
const AUDIO_TYPES = "audio/mpeg,audio/mp4,audio/aac,audio/ogg,audio/wav,.mp3,.m4a,.aac,.ogg,.wav";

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

type Recording = { quizId: string; questionId: string; recorder: MediaRecorder; stream: MediaStream; chunks: Blob[] };

export default function Content() {
  const { t, locale } = useI18n();
  const query = useQuery((o) => api.getTeacherContent(o));
  const [content, setContent] = useState<TeacherContent | null>(null);
  const data = content ?? query.data;
  // One upload or recording at a time, keyed by the lesson or question id.
  const [busy, setBusy] = useState<string | null>(null);
  const [recording, setRecording] = useState<Recording | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<{ title: string; onYes: () => void } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (confirming) dialog.current?.showModal();
    else dialog.current?.close();
  }, [confirming]);

  // Release the microphone if the page is left mid-recording.
  const live = useRef<Recording | null>(null);
  live.current = recording;
  useEffect(
    () => () => {
      const r = live.current;
      if (r) {
        r.recorder.onstop = null;
        if (r.recorder.state !== "inactive") r.recorder.stop();
        r.stream.getTracks().forEach((tr) => tr.stop());
      }
    },
    [],
  );

  /** Resolves true when the change went through, so forms know to clear. */
  const run = async (key: string, work: () => Promise<TeacherContent | null>): Promise<boolean> => {
    setError(null);
    setBusy(key);
    try {
      const next = await work();
      if (next) setContent(next);
      return true;
    } catch (e) {
      // A 4xx says why (e.g. "Learners are enrolled"); anything else is generic.
      setError(e instanceof ApiError && e.status >= 400 && e.status < 500 ? e.message : t("teacherContent", "error"));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const confirm = (title: string, onYes: () => void) => setConfirming({ title, onYes });

  const uploadVideo = async (lessonId: string) => {
    const file = await pickFile(VIDEO_TYPES);
    if (!file) return;
    await run(lessonId, async () => {
      const asset = await uploadFile("course_lesson", file);
      return api.attachCourseLessonVideo({ lessonId, assetId: asset.id }, { locale });
    });
  };

  const attachAudio = (quizId: string, questionId: string, file: File) =>
    run(questionId, async () => {
      const asset = await uploadFile("quiz_audio", file);
      return api.attachQuestionAudio({ quizId, questionId, assetId: asset.id }, { locale });
    });

  const pickAudio = async (quizId: string, questionId: string) => {
    const file = await pickFile(AUDIO_TYPES);
    if (file) await attachAudio(quizId, questionId, file);
  };

  const startRecording = async (quizId: string, questionId: string) => {
    setError(null);
    const format = recorderFormat();
    if (!format || !navigator.mediaDevices?.getUserMedia) {
      setError(t("teacherContent", "error"));
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError(t("teacherContent", "micDenied"));
      return;
    }
    const recorder = new MediaRecorder(stream, { mimeType: format.mime });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    recorder.onstop = () => {
      stream.getTracks().forEach((tr) => tr.stop());
      if (!chunks.length) return;
      const file = new File(chunks, `question-${questionId}.${format.ext}`, { type: format.stored });
      void attachAudio(quizId, questionId, file);
    };
    recorder.start();
    setRecording({ quizId, questionId, recorder, stream, chunks });
  };

  const stopRecording = () => {
    if (!recording) return;
    setRecording(null);
    if (recording.recorder.state !== "inactive") recording.recorder.stop();
  };

  return (
    <div className="screen screen-narrow">
      <AppBar title={t("teacherContent", "title")} fallback="/me" />
      <Loader query={{ ...query, data }}>
        {(c) => (
          <div className="content">
            {error ? <p className="error-text" role="alert">{error}</p> : null}
            {!c.courses.length && !c.quizzes.length ? <p className="t-body muted">{t("teacherContent", "empty")}</p> : null}

            <InlineAdd
              placeholder={t("teacherContent", "newCoursePlaceholder")}
              label={t("teacherContent", "newCourse")}
              disabled={!!busy}
              onAdd={(title) => run("new-course", () => api.createCourse({ title }, { locale }))}
            />

            {c.courses.length ? (
              <section className="stack">
                <SectionHeader title={t("teacherContent", "courses")} />
                {c.courses.map((course) => (
                  <Card key={course.id} className="list">
                    <div className="list-row">
                      <div className="grow stack-sm" style={{ gap: 2 }}>
                        <h3 className="t-subheading">{course.title}</h3>
                        {course.enrolled > 0 ? (
                          <p className="t-caption muted">
                            {course.enrolled} {t("teacherContent", "enrolled")}
                          </p>
                        ) : null}
                      </div>
                      <Chip
                        label={t("teacherContent", course.published ? "published" : "draft")}
                        tone={course.published ? "tertiary" : "neutral"}
                      />
                    </div>
                    <div className="row-wrap" style={{ padding: "0 14px 14px" }}>
                      <Button
                        variant={course.published ? "outlined" : "tonal"}
                        icon={course.published ? "visibility-off" : "publish"}
                        label={t("teacherContent", course.published ? "unpublish" : "publish")}
                        disabled={!!busy || (!course.published && course.lessons.length === 0)}
                        onClick={() =>
                          run(course.id, () => api.updateCourse({ courseId: course.id, patch: { published: !course.published } }, { locale }))
                        }
                      />
                      {course.enrolled === 0 ? (
                        <Button
                          variant="text"
                          icon="delete-outline"
                          label={t("teacherContent", "delete")}
                          disabled={!!busy}
                          onClick={() => confirm(course.title, () => run(course.id, () => api.deleteCourse(course.id, { locale })))}
                        />
                      ) : null}
                    </div>

                    {course.lessons.map((lesson) => (
                      <div key={lesson.id} className="list-row">
                        <Icon
                          name={lesson.assetId ? "check-circle" : "videocam"}
                          size={20}
                          color={lesson.assetId ? "var(--tertiary)" : "var(--on-surface-variant)"}
                        />
                        <div className="grow">
                          <p className="t-micro muted">
                            {t("teacherContent", "lesson")} {lesson.position}
                          </p>
                          <p className="t-body">{lesson.title}</p>
                        </div>
                        {busy === lesson.id ? (
                          <span className="spinner spinner-sm" aria-label={t("teacherContent", "uploading")} />
                        ) : (
                          <Button
                            variant="text"
                            icon="upload"
                            label={t("teacherContent", lesson.assetId ? "replaceVideo" : "uploadVideo")}
                            disabled={!!busy || !!recording}
                            onClick={() => uploadVideo(lesson.id)}
                          />
                        )}
                        {course.enrolled === 0 && busy !== lesson.id ? (
                          <button
                            type="button"
                            className="icon-btn muted"
                            disabled={!!busy}
                            aria-label={`${t("teacherContent", "delete")} · ${lesson.title}`}
                            onClick={() => confirm(lesson.title, () => run(lesson.id, () => api.deleteCourseLesson(lesson.id, { locale })))}
                          >
                            <Icon name="close" size={18} />
                          </button>
                        ) : null}
                      </div>
                    ))}

                    <div className="list-row" style={{ flexDirection: "column", alignItems: "stretch" }}>
                      <InlineAdd
                        placeholder={t("teacherContent", "newLessonPlaceholder")}
                        label={t("teacherContent", "addLesson")}
                        disabled={!!busy}
                        onAdd={(title) => run(course.id, () => api.addCourseLesson({ courseId: course.id, title }, { locale }))}
                      />
                      {!course.quizId ? (
                        <div>
                          <Button
                            variant="text"
                            icon="quiz"
                            label={t("teacherContent", "addQuiz")}
                            disabled={!!busy}
                            onClick={() => run(course.id, () => api.createQuiz({ courseId: course.id, title: course.title }, { locale }))}
                          />
                        </div>
                      ) : null}
                    </div>
                  </Card>
                ))}
              </section>
            ) : null}

            {c.quizzes.length ? (
              <section className="stack">
                <SectionHeader title={t("teacherContent", "quizzes")} />
                {c.quizzes.map((quiz) => (
                  <Card key={quiz.id} className="list">
                    <div className="list-row">
                      <h3 className="t-subheading grow">{quiz.title}</h3>
                      <button
                        type="button"
                        className="icon-btn muted"
                        disabled={!!busy}
                        aria-label={`${t("teacherContent", "delete")} · ${quiz.title}`}
                        onClick={() => confirm(quiz.title, () => run(quiz.id, () => api.deleteQuiz(quiz.id, { locale })))}
                      >
                        <Icon name="delete-outline" size={20} />
                      </button>
                    </div>
                    {quiz.questions.map((q) => (
                      <QuestionRow
                        key={q.id}
                        question={q}
                        busy={busy === q.id}
                        locked={!!busy || (!!recording && recording.questionId !== q.id)}
                        recording={recording?.questionId === q.id}
                        onRecord={() => startRecording(quiz.id, q.id)}
                        onStop={stopRecording}
                        onPick={() => pickAudio(quiz.id, q.id)}
                        onDelete={() =>
                          confirm(q.prompt, () => run(q.id, () => api.deleteQuizQuestion({ quizId: quiz.id, questionId: q.id }, { locale })))
                        }
                      />
                    ))}
                    <QuestionForm
                      disabled={!!busy}
                      onAdd={(question) => run(`${quiz.id}-new`, () => api.addQuizQuestion({ quizId: quiz.id, question }, { locale }))}
                    />
                  </Card>
                ))}
              </section>
            ) : null}
          </div>
        )}
      </Loader>

      <dialog ref={dialog} className="dialog" aria-labelledby="confirm-title" onClose={() => setConfirming(null)}>
        <h2 id="confirm-title" className="t-heading">{confirming?.title}</h2>
        <p className="t-body muted">{t("teacherContent", "confirmBody")}</p>
        <div className="btn-row">
          <Button variant="outlined" label={t("common", "cancel")} onClick={() => setConfirming(null)} />
          <Button
            variant="danger"
            label={t("teacherContent", "delete")}
            onClick={() => {
              const yes = confirming?.onYes;
              setConfirming(null);
              yes?.();
            }}
          />
        </div>
      </dialog>
    </div>
  );
}

/** A one-line text field with an add button; clears itself after adding. */
function InlineAdd({
  placeholder,
  label,
  disabled,
  onAdd,
}: {
  placeholder: string;
  label: string;
  disabled: boolean;
  onAdd: (text: string) => Promise<boolean>;
}) {
  const [text, setText] = useState("");
  const value = text.trim();
  return (
    <form
      className="row"
      onSubmit={async (e) => {
        e.preventDefault();
        if (disabled || !value) return;
        if (await onAdd(value)) setText("");
      }}
    >
      <input
        className="input grow"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        maxLength={200}
      />
      <Button type="submit" variant="tonal" icon="add" label={label} disabled={disabled || !value} />
    </form>
  );
}

/** Write a listening question: a prompt, 2-4 answer words, the right one,
 *  and an optional explanation shown after answering. The clip is recorded
 *  afterwards, on the question's row. */
function QuestionForm({ disabled, onAdd }: { disabled: boolean; onAdd: (q: QuizQuestionInput) => Promise<boolean> }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [correct, setCorrect] = useState(0);
  const [explanation, setExplanation] = useState("");
  const filled = options.map((o) => o.trim());
  const valid = prompt.trim() !== "" && filled.every(Boolean) && correct < filled.length;

  if (!open) {
    return (
      <div className="list-row">
        <Button variant="text" icon="add" label={t("teacherContent", "addQuestion")} disabled={disabled} onClick={() => setOpen(true)} />
      </div>
    );
  }

  const save = async () => {
    const ok = await onAdd({
      prompt: prompt.trim(),
      options: filled.map((word) => ({ word })),
      correct,
      explanation: explanation.trim(),
    });
    if (!ok) return;
    setPrompt("");
    setOptions(["", ""]);
    setCorrect(0);
    setExplanation("");
    setOpen(false);
  };

  return (
    <form
      className="list-row stack"
      style={{ alignItems: "stretch", flexDirection: "column" }}
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled && valid) void save();
      }}
    >
      <input
        className="input"
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        placeholder={t("teacherContent", "promptPlaceholder")}
        aria-label={t("teacherContent", "promptPlaceholder")}
        maxLength={200}
        autoFocus
      />
      <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0, gap: 8 }}>
        <legend className="t-micro muted" style={{ marginBottom: 8 }}>{t("teacherContent", "optionsHint")}</legend>
        {options.map((value, i) => {
          const name = `${t("teacherContent", "option")} ${"ABCD"[i]}`;
          return (
            <div key={i} className="row">
              <input
                type="radio"
                name="correct"
                checked={correct === i}
                onChange={() => setCorrect(i)}
                aria-label={name}
                style={{ width: 20, height: 20, accentColor: "var(--tertiary)" }}
              />
              <input
                className="input grow"
                value={value}
                onChange={(e) => setOptions((prev) => prev.map((o, j) => (j === i ? e.target.value : o)))}
                placeholder={name}
                aria-label={name}
                maxLength={80}
              />
              {options.length > 2 ? (
                <button
                  type="button"
                  className="icon-btn muted"
                  aria-label={`${t("teacherContent", "delete")} · ${name}`}
                  onClick={() => {
                    setOptions((prev) => prev.filter((_, j) => j !== i));
                    setCorrect((c) => (c === i ? 0 : c > i ? c - 1 : c));
                  }}
                >
                  <Icon name="close" size={18} />
                </button>
              ) : null}
            </div>
          );
        })}
      </fieldset>
      {options.length < 4 ? (
        <div>
          <Button variant="text" icon="add" label={t("teacherContent", "addOption")} onClick={() => setOptions((prev) => [...prev, ""])} />
        </div>
      ) : null}
      <textarea
        className="textarea"
        value={explanation}
        onChange={(e) => setExplanation(e.target.value)}
        placeholder={t("teacherContent", "explanationPlaceholder")}
        aria-label={t("teacherContent", "explanationPlaceholder")}
        maxLength={600}
        style={{ minHeight: 70 }}
      />
      <div className="row-wrap">
        <Button type="submit" icon="check" label={t("teacherContent", "saveQuestion")} disabled={disabled || !valid} />
        <Button variant="text" label={t("common", "cancel")} onClick={() => setOpen(false)} />
      </div>
    </form>
  );
}

function QuestionRow({
  question,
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
    <div className="list-row stack" style={{ alignItems: "stretch", flexDirection: "column", gap: 12 }}>
      <div className="row">
        <p className="t-body grow">{question.prompt}</p>
        <Chip label={t("teacherContent", question.audioAssetId ? "recorded" : "missing")} />
        <button type="button" className="icon-btn muted" disabled={locked} onClick={onDelete} aria-label={`${t("teacherContent", "delete")} · ${question.prompt}`}>
          <Icon name="close" size={18} />
        </button>
      </div>
      {question.options.length ? (
        <p className="t-caption muted">
          {question.options.map((w, i) => `${"ABCD"[i]}. ${w}${"ABCD"[i] === question.correct ? " ✓" : ""}`).join("   ")}
        </p>
      ) : null}
      {question.audioAssetId ? (
        <ClipPlayer
          assetId={question.audioAssetId}
          rate={1}
          title={t("teacherContent", "play")}
          hint={question.prompt}
          unavailable={t("quiz", "noAudio")}
        />
      ) : null}
      <div className="row-wrap">
        {busy ? (
          <span className="row t-label muted" role="status">
            <span className="spinner spinner-sm" aria-hidden="true" />
            {t("teacherContent", "uploading")}
          </span>
        ) : recording ? (
          <Button icon="stop" label={t("teacherContent", "stop")} onClick={onStop} />
        ) : (
          <>
            <Button variant="outlined" icon="mic" label={t("teacherContent", "record")} disabled={locked} onClick={onRecord} />
            <Button variant="text" icon="attach-file" label={t("teacherContent", "pickFile")} disabled={locked} onClick={onPick} />
          </>
        )}
      </div>
    </div>
  );
}
