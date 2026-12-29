/* One course, as its teacher writes it: what it is, its lessons and their
 * videos, and its listening quiz. Every change returns the refreshed list. */

import { useState } from "react";
import { ActivityIndicator, Platform, StyleSheet, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder } from "expo-audio";
import { AppBar, useBack } from "@/components/AppBar";
import { ClipPlayer } from "@/components/ClipPlayer";
import { MoreMenu, type MenuItem } from "@/components/MoreMenu";
import { Body, Loader, Page } from "@/components/Screen";
import { Button, Callout, Chip, ConfirmDialog, Empty, ErrorNote, Field, Icon, IconButton, Section, Select, Status, Txt } from "@/components/ui";
import { api, useQuery } from "@/hooks/useApi";
import { errorText } from "@/lib/errors";
import { AUDIO_TYPES, pickDocument, pickMedia } from "@/lib/files";
import { useI18n } from "@/lib/i18n";
import { colors, layout, spacing } from "@/lib/theme";
import { uploadFile, type LocalFile } from "@/lib/upload";
import type { ContentCourse, ContentQuestion, ContentQuiz, CoursePatch, Onboarding, QuizQuestionInput, RequestOptions, TeacherContent } from "@/lib/api/types";

type Run = (key: string, work: (o: RequestOptions) => Promise<TeacherContent>) => Promise<boolean>;
type Confirm = (title: string, onYes: () => void) => void;

export default function ContentCoursePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const back = useBack("/teacher-content");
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
    <Page>
      <AppBar fallback="/teacher-content" />
      <Loader query={query} skeleton="detail" page>
        {({ content: loaded, options }) => {
          const content = changed ?? loaded;
          const course = content.courses.find((c) => c.id === id);
          if (!course) return <Empty icon="video-library">{t("teacherContent", "notFound")}</Empty>;
          const quiz = content.quizzes.find((q) => q.id === course.quizId);
          return (
            <Body>
              <Details course={course} options={options} busy={busy} run={run} />
              <Publish course={course} busy={busy} run={run} />
              {error ? <ErrorNote>{error}</ErrorNote> : null}
              <Lessons course={course} busy={busy} run={run} confirm={confirm} />
              <Quiz course={course} quiz={quiz} busy={busy} run={run} confirm={confirm} onError={setError} />
              {course.enrolled === 0 ? (
                <Button
                  variant="text"
                  tone="danger"
                  disabled={busy !== null}
                  label={t("teacherContent", "deleteCourse")}
                  onPress={() =>
                    confirm(course.title, async () => {
                      setBusy("delete");
                      try {
                        await api.deleteCourse(course.id, { locale });
                        back();
                      } catch (e) {
                        setError(errorText(e, locale));
                      } finally {
                        setBusy(null);
                      }
                    })
                  }
                />
              ) : null}
            </Body>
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
    </Page>
  );
}

function Details({ course: c, options, busy, run }: { course: ContentCourse; options: Onboarding; busy: string | null; run: Run }) {
  const { t } = useI18n();
  const [form, setForm] = useState<Required<Omit<CoursePatch, "published">> | null>(null);
  const language = options.languages.find((l) => l.slug === c.language)?.name;

  if (!form) {
    return (
      <View style={{ gap: spacing.sm }}>
        <Txt variant="title">{c.title}</Txt>
        <Txt muted>{[language, c.level, `${c.minutes} min`].filter(Boolean).join(" · ")}</Txt>
        {c.description ? <Txt>{c.description}</Txt> : null}
        <Button
          variant="text"
          label={t("teacherContent", "editDetails")}
          onPress={() => setForm({ title: c.title, description: c.description, language: c.language, level: c.level, minutes: c.minutes })}
        />
      </View>
    );
  }
  const set = (patch: Partial<typeof form>) => setForm({ ...form, ...patch });
  const levels = options.levels.map((l) => ({ value: l.code, label: `${l.code} · ${l.label}` }));
  return (
    <View style={{ gap: spacing.lg }}>
      <Field label={t("teacherContent", "courseTitle")} maxLength={200} value={form.title} onChangeText={(title) => set({ title })} />
      <Field label={t("teacherContent", "description")} multiline maxLength={2000} value={form.description} onChangeText={(description) => set({ description })} />
      <Select
        label={t("lessons", "languageLabel")}
        value={form.language}
        options={[{ value: "", label: t("teacherContent", "noLanguage") }, ...options.languages.map((l) => ({ value: l.slug, label: l.name }))]}
        onChange={(v) => set({ language: v })}
      />
      <Select
        label={t("lessonDetail", "level")}
        value={form.level}
        options={levels.some((l) => l.value === form.level) ? levels : [{ value: form.level, label: form.level }, ...levels]}
        onChange={(level) => set({ level })}
      />
      <View style={s.actions}>
        <Button
          busy={busy === "details"}
          disabled={busy !== null || !form.title.trim()}
          label={t("common", "save")}
          onPress={async () => {
            if (await run("details", (o) => api.updateCourse({ courseId: c.id, patch: { ...form, title: form.title.trim() } }, o))) setForm(null);
          }}
        />
        <Button variant="text" tone="quiet" label={t("common", "cancel")} onPress={() => setForm(null)} />
      </View>
    </View>
  );
}

function Publish({ course: c, busy, run }: { course: ContentCourse; busy: string | null; run: Run }) {
  const { t, fill } = useI18n();
  const ready = c.lessons.some((l) => l.assetId);
  const set = (published: boolean) => run("publish", (o) => api.updateCourse({ courseId: c.id, patch: { published } }, o));
  const note = !c.published
    ? t("teacherContent", ready ? "draftHint" : "needsVideo")
    : !c.enrolled
      ? t("teacherContent", "publishedHint")
      : c.enrolled === 1
        ? t("teacherContent", "oneLearner")
        : fill(t("teacherContent", "learnerCount"), { n: c.enrolled });
  return (
    <View style={{ gap: spacing.sm }}>
      <Status tone={c.published ? "good" : "neutral"} label={t("teacherContent", c.published ? "published" : "draft")} />
      <Txt variant="label" muted>
        {note}
      </Txt>
      {c.published ? (
        <Button variant="text" tone="quiet" busy={busy === "publish"} disabled={busy !== null} label={t("teacherContent", "unpublish")} onPress={() => set(false)} />
      ) : (
        <Button busy={busy === "publish"} disabled={busy !== null || !ready} label={t("teacherContent", "publish")} onPress={() => set(true)} style={{ alignSelf: "flex-start" }} />
      )}
    </View>
  );
}

function Uploading() {
  const { t } = useI18n();
  return (
    <View style={s.uploading}>
      <ActivityIndicator color={colors.primary} />
      <Txt variant="label" muted>
        {t("teacherContent", "uploading")}
      </Txt>
    </View>
  );
}

function Lessons({ course, busy, run, confirm }: { course: ContentCourse; busy: string | null; run: Run; confirm: Confirm }) {
  const { t } = useI18n();
  const [editing, setEditing] = useState<string | null>(null);

  const upload = async (lessonId: string) => {
    const file = await pickMedia("videos").catch(() => null);
    if (!file) return;
    await run(lessonId, async (o) => {
      const asset = await uploadFile("course_lesson", file);
      return api.attachCourseLessonVideo({ lessonId, assetId: asset.id }, o);
    });
  };
  const menu = (l: ContentCourse["lessons"][number]): MenuItem[] => [
    { icon: "edit", label: t("teacherContent", "rename"), onPress: () => setEditing(l.id) },
    ...(l.assetId ? [{ icon: "sync" as const, label: t("teacherContent", "replaceVideo"), onPress: () => void upload(l.id) }] : []),
    ...(course.enrolled === 0
      ? [{ icon: "delete-outline" as const, label: t("teacherContent", "delete"), danger: true, onPress: () => confirm(l.title, () => void run(l.id, (o) => api.deleteCourseLesson(l.id, o))) }]
      : []),
  ];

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
          <View key={l.id} style={s.lesson}>
            <Txt variant="subheading" muted style={{ width: 24 }}>
              {l.position}
            </Txt>
            <View style={{ flex: 1 }}>
              <Txt variant="subheading">{l.title}</Txt>
              {busy === l.id ? (
                <Uploading />
              ) : l.assetId ? (
                <Txt variant="label" muted>
                  {l.minutes} min
                </Txt>
              ) : (
                <Button variant="text" disabled={busy !== null} label={t("teacherContent", "uploadVideo")} onPress={() => upload(l.id)} />
              )}
            </View>
            <MoreMenu title={l.title} items={busy === null ? menu(l) : []} />
          </View>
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
        <Button variant="text" disabled={busy !== null} label={t("teacherContent", "addLesson")} onPress={() => setEditing("new")} />
      )}
    </Section>
  );
}

/** One title, saved in place. */
function TitleForm({ initial = "", label, cta, busy, onSave, onClose }: { initial?: string; label: string; cta: string; busy: boolean; onSave: (title: string) => Promise<boolean>; onClose: () => void }) {
  const { t } = useI18n();
  const [title, setTitle] = useState(initial);
  const save = async () => {
    if (title.trim() && (await onSave(title.trim()))) onClose();
  };
  return (
    <View style={{ gap: spacing.sm, paddingVertical: spacing.sm }}>
      <Field label={label} autoFocus maxLength={200} value={title} onChangeText={setTitle} onSubmitEditing={save} returnKeyType="done" />
      <View style={s.actions}>
        <Button variant="text" busy={busy} disabled={!title.trim()} label={cta} onPress={save} />
        <Button variant="text" tone="quiet" label={t("common", "cancel")} onPress={onClose} />
      </View>
    </View>
  );
}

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
  const [recording, setRecording] = useState<string | null>(null);
  // Leaving the page releases the recorder, and the microphone with it.
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  if (!quiz) {
    return (
      <Section title={t("teacherContent", "quiz")}>
        <Txt muted>{t("teacherContent", "quizLead")}</Txt>
        <Button variant="text" busy={busy === "quiz"} disabled={busy !== null} label={t("teacherContent", "addQuiz")} onPress={() => run("quiz", (o) => api.createQuiz({ courseId: course.id, title: course.title }, o))} />
      </Section>
    );
  }

  const attach = (questionId: string, file: LocalFile) =>
    run(questionId, async (o) => {
      const asset = await uploadFile("quiz_audio", file);
      return api.attachQuestionAudio({ quizId: quiz.id, questionId, assetId: asset.id }, o);
    });
  const pick = async (questionId: string) => {
    const file = await pickDocument(AUDIO_TYPES).catch(() => null);
    if (file) await attach(questionId, file);
  };
  const record = async (questionId: string) => {
    onError(null);
    try {
      const perm = await AudioModule.requestRecordingPermissionsAsync();
      if (!perm.granted) return onError(t("teacherContent", "micDenied"));
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecording(questionId);
    } catch {
      onError(t("teacherContent", "error"));
    }
  };
  const stop = async () => {
    const questionId = recording;
    setRecording(null);
    if (!questionId) return;
    try {
      await recorder.stop();
      // Playback needs the normal session back, or iOS routes audio to the earpiece.
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    } catch {
      return onError(t("teacherContent", "error"));
    }
    if (!recorder.uri) return;
    // HIGH_QUALITY records AAC in an .m4a container (webm in browsers).
    const web = Platform.OS === "web";
    await attach(questionId, {
      uri: recorder.uri,
      filename: `question-${questionId}.${web ? "ogg" : "m4a"}`,
      contentType: web ? "audio/ogg" : "audio/mp4",
      sizeBytes: 0,
    });
  };
  const silent = quiz.questions.some((q) => !q.audioAssetId);

  return (
    <Section
      title={t("teacherContent", "quiz")}
      action={
        <MoreMenu
          title={t("teacherContent", "quiz")}
          items={[
            {
              icon: "delete-outline",
              label: t("teacherContent", "deleteQuiz"),
              danger: true,
              onPress: () => confirm(t("teacherContent", "deleteQuiz"), () => void run("quiz", (o) => api.deleteQuiz(quiz.id, o))),
            },
          ]}
        />
      }
    >
      <View style={{ gap: spacing.xl }}>
        {silent ? <Callout icon="mic-none">{t("teacherContent", "needsClips")}</Callout> : quiz.questions.length === 0 ? <Txt muted>{t("teacherContent", "quizLead")}</Txt> : null}
        {quiz.questions.map((q) => (
          <Question
            key={q.id}
            question={q}
            busy={busy === q.id}
            locked={busy !== null || (recording !== null && recording !== q.id)}
            recording={recording === q.id}
            onRecord={() => record(q.id)}
            onStop={stop}
            onPick={() => pick(q.id)}
            onDelete={() => confirm(q.prompt, () => void run(q.id, (o) => api.deleteQuizQuestion({ quizId: quiz.id, questionId: q.id }, o)))}
          />
        ))}
        {writing ? (
          <QuestionForm busy={busy === "new-question"} onAdd={(question) => run("new-question", (o) => api.addQuizQuestion({ quizId: quiz.id, question }, o))} onClose={() => setWriting(false)} />
        ) : (
          <Button variant="text" disabled={busy !== null} label={t("teacherContent", "addQuestion")} onPress={() => setWriting(true)} />
        )}
      </View>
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
  const items: MenuItem[] =
    locked || recording
      ? []
      : [
          ...(q.audioAssetId
            ? [
                { icon: "mic" as const, label: t("teacherContent", "recordAgain"), onPress: onRecord },
                { icon: "upload-file" as const, label: t("teacherContent", "pickFile"), onPress: onPick },
              ]
            : []),
          { icon: "delete-outline", label: t("teacherContent", "delete"), danger: true, onPress: onDelete },
        ];
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Txt variant="subheading">{q.prompt}</Txt>
          {q.options.map((word, i) => {
            const right = "ABCD"[i] === q.correct;
            return (
              <Txt key={i} muted={!right} bold={right} color={right ? colors.tertiary : undefined}>
                {"ABCD"[i]}. {word} {right ? <Icon name="check" size={18} color={colors.tertiary} label={t("teacherContent", "rightAnswer")} /> : null}
              </Txt>
            );
          })}
        </View>
        <MoreMenu title={q.prompt} items={items} />
      </View>
      {busy ? (
        <Uploading />
      ) : recording ? (
        <View style={s.actions}>
          <Status tone="error" label={t("teacherContent", "recording")} />
          <Button icon="stop" label={t("teacherContent", "stop")} onPress={onStop} />
        </View>
      ) : q.audioAssetId ? (
        <ClipPlayer assetId={q.audioAssetId} caption={t("teacherContent", "clip")} />
      ) : (
        <View style={s.actions}>
          <Button variant="text" disabled={locked} label={t("teacherContent", "record")} onPress={onRecord} />
          <Button variant="text" tone="quiet" disabled={locked} label={t("teacherContent", "pickFile")} onPress={onPick} />
        </View>
      )}
    </View>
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
  const name = (i: number) => `${t("teacherContent", "option")} ${"ABCD"[i]}`;

  return (
    <View style={{ gap: spacing.lg }}>
      <Field label={t("teacherContent", "prompt")} autoFocus maxLength={200} value={prompt} placeholder={t("teacherContent", "promptPlaceholder")} onChangeText={setPrompt} />
      {options.map((value, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "flex-end" }}>
          <View style={{ flex: 1 }}>
            <Field label={name(i)} maxLength={80} value={value} onChangeText={(v) => setOptions((prev) => prev.map((o, j) => (j === i ? v : o)))} />
          </View>
          {options.length > 2 ? (
            <IconButton
              name="close"
              size={20}
              color={colors.onSurfaceVariant}
              label={`${t("common", "remove")}: ${name(i)}`}
              onPress={() => {
                setOptions((prev) => prev.filter((_, j) => j !== i));
                setCorrect((c) => (c === i ? 0 : c > i ? c - 1 : c));
              }}
              style={{ marginRight: -11 }}
            />
          ) : null}
        </View>
      ))}
      {options.length < 4 ? <Button variant="text" label={t("teacherContent", "addOption")} onPress={() => setOptions((prev) => [...prev, ""])} /> : null}
      <View style={{ gap: spacing.sm }}>
        <Txt variant="label">{t("teacherContent", "rightAnswer")}</Txt>
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          {options.map((_, i) => (
            <Chip key={i} label={"ABCD"[i]} selected={correct === i} onPress={() => setCorrect(i)} />
          ))}
        </View>
      </View>
      <Field label={t("teacherContent", "explanationPlaceholder")} multiline maxLength={600} value={explanation} onChangeText={setExplanation} />
      <View style={s.actions}>
        <Button
          busy={busy}
          disabled={prompt.trim() === "" || !words.every(Boolean)}
          label={t("teacherContent", "saveQuestion")}
          onPress={async () => {
            if (await onAdd({ prompt: prompt.trim(), options: words.map((word) => ({ word })), correct, explanation: explanation.trim() })) onClose();
          }}
        />
        <Button variant="text" tone="quiet" label={t("common", "cancel")} onPress={onClose} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  actions: { flexDirection: "row", alignItems: "center", gap: spacing.xl },
  uploading: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: layout.hitTarget },
  lesson: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md, paddingVertical: spacing.sm },
});
