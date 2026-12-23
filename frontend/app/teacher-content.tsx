import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
} from "expo-audio";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppBar } from "@/components/AppBar";
import { ClipPlayer } from "@/components/ClipPlayer";
import { Loader } from "@/components/Screen";
import { Button, Card, Chip, Icon, SectionHeader, Txt, withFont } from "@/components/ui";
import { api, useQuery } from "@/hooks/useApi";
import { ApiError } from "@/lib/api";
import type { ContentQuestion, QuizQuestionInput, TeacherContent } from "@/lib/api/types";
import { pickDocument } from "@/lib/files";
import { useI18n } from "@/lib/i18n";
import { uploadFile, type LocalFile } from "@/lib/upload";
import { colors, radius, spacing, layout, border } from "@/lib/theme";

/* The teacher's recorded content, and where it is authored.
 *
 * Create a course (a draft), add lessons, give each a video picked from the
 * phone's library, optionally add a quiz and write its questions, then
 * publish. Quiz questions take a clip recorded here (or an audio file). Each
 * upload goes straight to storage, then is attached to its lesson or
 * question, and every change returns the refreshed list. */
export default function TeacherContentScreen() {
  const { t, locale } = useI18n();
  const query = useQuery((o) => api.getTeacherContent(o));
  const [content, setContent] = useState<TeacherContent | null>(null);
  const data = content ?? query.data;

  // One upload or recording at a time, keyed by the lesson or question id.
  const [busy, setBusy] = useState<string | null>(null);
  const [recording, setRecording] = useState<{ quizId: string; questionId: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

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
      setError(
        e instanceof ApiError && e.status >= 400 && e.status < 500
          ? e.message
          : t("teacherContent", "error"),
      );
      return false;
    } finally {
      setBusy(null);
    }
  };

  const confirm = (title: string, onYes: () => void) =>
    Alert.alert(title, t("teacherContent", "confirmBody"), [
      { text: t("common", "cancel"), style: "cancel" },
      { text: t("teacherContent", "delete"), style: "destructive", onPress: onYes },
    ]);

  const uploadVideo = (lessonId: string) =>
    run(lessonId, async () => {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setError(t("teacherContent", "libraryDenied"));
        return null;
      }
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["videos"], quality: 1 });
      const a = res.canceled ? null : res.assets[0];
      if (!a) return null;
      const asset = await uploadFile("course_lesson", {
        uri: a.uri,
        filename: a.fileName ?? `lesson-${lessonId}.mp4`,
        contentType: a.mimeType ?? "video/mp4",
        sizeBytes: a.fileSize ?? 0,
      });
      return api.attachCourseLessonVideo({ lessonId, assetId: asset.id }, { locale });
    });

  const attachAudio = (quizId: string, questionId: string, file: LocalFile) =>
    run(questionId, async () => {
      const asset = await uploadFile("quiz_audio", file);
      return api.attachQuestionAudio({ quizId, questionId, assetId: asset.id }, { locale });
    });

  const pickAudio = async (quizId: string, questionId: string) => {
    const file = await pickDocument(["audio/*"]);
    if (file) await attachAudio(quizId, questionId, file);
  };

  const startRecording = async (quizId: string, questionId: string) => {
    setError(null);
    const perm = await AudioModule.requestRecordingPermissionsAsync();
    if (!perm.granted) {
      setError(t("teacherContent", "micDenied"));
      return;
    }
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecording({ quizId, questionId });
    } catch {
      setError(t("teacherContent", "error"));
    }
  };

  const stopRecording = async () => {
    if (!recording) return;
    const { quizId, questionId } = recording;
    setRecording(null);
    try {
      await recorder.stop();
      // Playback needs the normal session back, or iOS routes audio to the earpiece.
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    } catch {
      setError(t("teacherContent", "error"));
      return;
    }
    const uri = recorder.uri;
    if (!uri) return;
    // HIGH_QUALITY records AAC in an .m4a container (webm in browsers).
    const web = Platform.OS === "web";
    await attachAudio(quizId, questionId, {
      uri,
      filename: `question-${questionId}.${web ? "webm" : "m4a"}`,
      contentType: web ? "audio/ogg" : "audio/mp4",
      sizeBytes: 0,
    });
  };

  return (
    <SafeAreaView style={s.root} edges={["top"]}>
      <AppBar title={t("teacherContent", "title")} />
      <Loader query={{ ...query, data }}>
        {(c) => (
          <ScrollView contentContainerStyle={s.scroll}>
            {error ? (
              <Txt variant="label" color={colors.error}>
                {error}
              </Txt>
            ) : null}

            {!c.courses.length && !c.quizzes.length ? (
              <Txt variant="body" color={colors.onSurfaceVariant}>
                {t("teacherContent", "empty")}
              </Txt>
            ) : null}

            <InlineAdd
              placeholder={t("teacherContent", "newCoursePlaceholder")}
              label={t("teacherContent", "newCourse")}
              disabled={!!busy}
              onAdd={(title) => run("new-course", () => api.createCourse({ title }, { locale }))}
            />

            {c.courses.length ? <SectionHeader title={t("teacherContent", "courses")} /> : null}
            {c.courses.map((course) => (
              <Card key={course.id} style={{ padding: 0, overflow: "hidden" }}>
                <View style={s.cardHead}>
                  <View style={{ flex: 1, gap: spacing.xxs }}>
                    <Txt variant="subheading">{course.title}</Txt>
                    {course.enrolled > 0 ? (
                      <Txt variant="caption" color={colors.onSurfaceVariant}>
                        {course.enrolled} {t("teacherContent", "enrolled")}
                      </Txt>
                    ) : null}
                  </View>
                  <Chip
                    label={t("teacherContent", course.published ? "published" : "draft")}
                    tone={course.published ? "tertiary" : "neutral"}
                  />
                </View>
                <View style={[s.actions, s.cardActions]}>
                  <Button
                    variant={course.published ? "outlined" : "tonal"}
                    icon={course.published ? "visibility-off" : "publish"}
                    label={t("teacherContent", course.published ? "unpublish" : "publish")}
                    disabled={!!busy || (!course.published && course.lessons.length === 0)}
                    onPress={() =>
                      run(course.id, () =>
                        api.updateCourse(
                          { courseId: course.id, patch: { published: !course.published } },
                          { locale },
                        ),
                      )
                    }
                  />
                  {course.enrolled === 0 ? (
                    <Button
                      variant="text"
                      icon="delete-outline"
                      label={t("teacherContent", "delete")}
                      disabled={!!busy}
                      onPress={() =>
                        confirm(course.title, () =>
                          run(course.id, () => api.deleteCourse(course.id, { locale })),
                        )
                      }
                    />
                  ) : null}
                </View>
                {course.lessons.map((lesson) => (
                  <View key={lesson.id} style={[s.row, s.divider]}>
                    <Icon
                      name={lesson.assetId ? "check-circle" : "videocam"}
                      size={20}
                      color={lesson.assetId ? colors.tertiary : colors.onSurfaceVariant}
                    />
                    <View style={{ flex: 1 }}>
                      <Txt variant="micro" color={colors.onSurfaceVariant}>
                        {t("teacherContent", "lesson")} {lesson.position}
                      </Txt>
                      <Txt variant="body">{lesson.title}</Txt>
                    </View>
                    {busy === lesson.id ? (
                      <ActivityIndicator color={colors.primary} />
                    ) : (
                      <Button
                        variant="text"
                        icon="upload"
                        label={
                          lesson.assetId
                            ? t("teacherContent", "replaceVideo")
                            : t("teacherContent", "uploadVideo")
                        }
                        disabled={!!busy || !!recording}
                        onPress={() => uploadVideo(lesson.id)}
                      />
                    )}
                    {course.enrolled === 0 && busy !== lesson.id ? (
                      <Pressable
                        hitSlop={8}
                        disabled={!!busy}
                        accessibilityLabel={t("teacherContent", "delete")}
                        onPress={() =>
                          confirm(lesson.title, () =>
                            run(lesson.id, () => api.deleteCourseLesson(lesson.id, { locale })),
                          )
                        }
                      >
                        <Icon name="close" size={18} color={colors.outline} />
                      </Pressable>
                    ) : null}
                  </View>
                ))}
                <View style={[s.divider, { padding: spacing.lg, gap: spacing.md }]}>
                  <InlineAdd
                    placeholder={t("teacherContent", "newLessonPlaceholder")}
                    label={t("teacherContent", "addLesson")}
                    disabled={!!busy}
                    onAdd={(title) =>
                      run(course.id, () => api.addCourseLesson({ courseId: course.id, title }, { locale }))
                    }
                  />
                  {!course.quizId ? (
                    <Button
                      variant="text"
                      icon="quiz"
                      label={t("teacherContent", "addQuiz")}
                      disabled={!!busy}
                      onPress={() =>
                        run(course.id, () =>
                          api.createQuiz({ courseId: course.id, title: course.title }, { locale }),
                        )
                      }
                    />
                  ) : null}
                </View>
              </Card>
            ))}

            {c.quizzes.length ? <SectionHeader title={t("teacherContent", "quizzes")} /> : null}
            {c.quizzes.map((quiz) => (
              <Card key={quiz.id} style={{ padding: 0, overflow: "hidden" }}>
                <View style={s.cardHead}>
                  <Txt variant="subheading" style={{ flex: 1 }}>
                    {quiz.title}
                  </Txt>
                  <Pressable
                    hitSlop={8}
                    disabled={!!busy}
                    accessibilityLabel={t("teacherContent", "delete")}
                    onPress={() =>
                      confirm(quiz.title, () => run(quiz.id, () => api.deleteQuiz(quiz.id, { locale })))
                    }
                  >
                    <Icon name="delete-outline" size={20} color={colors.outline} />
                  </Pressable>
                </View>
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
                      confirm(q.prompt, () =>
                        run(q.id, () =>
                          api.deleteQuizQuestion({ quizId: quiz.id, questionId: q.id }, { locale }),
                        ),
                      )
                    }
                  />
                ))}
                <QuestionForm
                  disabled={!!busy}
                  onAdd={(question) =>
                    run(`${quiz.id}-new`, () => api.addQuizQuestion({ quizId: quiz.id, question }, { locale }))
                  }
                />
              </Card>
            ))}
          </ScrollView>
        )}
      </Loader>
    </SafeAreaView>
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
    <View style={s.inlineAdd}>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={placeholder}
        placeholderTextColor={colors.onSurfaceVariant}
        style={withFont([s.input, { flex: 1 }])}
        maxLength={200}
        returnKeyType="done"
      />
      <Button
        variant="tonal"
        icon="add"
        label={label}
        disabled={disabled || !value}
        onPress={async () => {
          if (await onAdd(value)) setText("");
        }}
      />
    </View>
  );
}

/** Write a listening question: a prompt, 2-4 answer words, the right one,
 * and an optional explanation shown after answering. The clip is recorded
 * afterwards, on the question's row. */
function QuestionForm({
  disabled,
  onAdd,
}: {
  disabled: boolean;
  onAdd: (q: QuizQuestionInput) => Promise<boolean>;
}) {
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
      <View style={[s.divider, { padding: spacing.lg }]}>
        <Button
          variant="text"
          icon="add"
          label={t("teacherContent", "addQuestion")}
          disabled={disabled}
          onPress={() => setOpen(true)}
        />
      </View>
    );
  }

  return (
    <View style={[s.divider, s.question]}>
      <TextInput
        value={prompt}
        onChangeText={setPrompt}
        placeholder={t("teacherContent", "promptPlaceholder")}
        placeholderTextColor={colors.onSurfaceVariant}
        style={withFont(s.input)}
        maxLength={200}
      />
      <Txt variant="micro" color={colors.onSurfaceVariant}>
        {t("teacherContent", "optionsHint")}
      </Txt>
      {options.map((value, i) => (
        <View key={i} style={s.inlineAdd}>
          <Pressable
            hitSlop={8}
            onPress={() => setCorrect(i)}
            accessibilityRole="radio"
            accessibilityState={{ checked: correct === i }}
          >
            <Icon
              name={correct === i ? "radio-button-checked" : "radio-button-unchecked"}
              size={22}
              color={correct === i ? colors.tertiary : colors.outline}
            />
          </Pressable>
          <TextInput
            value={value}
            onChangeText={(v) => setOptions((prev) => prev.map((o, j) => (j === i ? v : o)))}
            placeholder={`${t("teacherContent", "option")} ${"ABCD"[i]}`}
            placeholderTextColor={colors.onSurfaceVariant}
            style={withFont([s.input, { flex: 1 }])}
            maxLength={80}
          />
          {options.length > 2 ? (
            <Pressable
              hitSlop={8}
              onPress={() => {
                setOptions((prev) => prev.filter((_, j) => j !== i));
                setCorrect((c) => (c === i ? 0 : c > i ? c - 1 : c));
              }}
            >
              <Icon name="close" size={18} color={colors.outline} />
            </Pressable>
          ) : null}
        </View>
      ))}
      {options.length < 4 ? (
        <Button
          variant="text"
          icon="add"
          label={t("teacherContent", "addOption")}
          onPress={() => setOptions((prev) => [...prev, ""])}
        />
      ) : null}
      <TextInput
        value={explanation}
        onChangeText={setExplanation}
        placeholder={t("teacherContent", "explanationPlaceholder")}
        placeholderTextColor={colors.onSurfaceVariant}
        style={withFont([s.input, { minHeight: 70, textAlignVertical: "top" }])}
        multiline
        maxLength={600}
      />
      <View style={s.actions}>
        <Button
          icon="check"
          label={t("teacherContent", "saveQuestion")}
          disabled={disabled || !valid}
          onPress={async () => {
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
          }}
        />
        <Button variant="text" label={t("common", "cancel")} onPress={() => setOpen(false)} />
      </View>
    </View>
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
    <View style={[s.question, s.divider]}>
      <View style={s.questionHead}>
        <Txt variant="body" style={{ flex: 1 }}>
          {question.prompt}
        </Txt>
        <Chip
          label={
            question.audioAssetId ? t("teacherContent", "recorded") : t("teacherContent", "missing")
          }
        />
        <Pressable
          hitSlop={8}
          disabled={locked}
          onPress={onDelete}
          accessibilityLabel={t("teacherContent", "delete")}
        >
          <Icon name="close" size={18} color={colors.outline} />
        </Pressable>
      </View>
      {question.options.length ? (
        <Txt variant="caption" color={colors.onSurfaceVariant}>
          {question.options
            .map((w, i) => `${"ABCD"[i]}. ${w}${"ABCD"[i] === question.correct ? " ✓" : ""}`)
            .join("   ")}
        </Txt>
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
      <View style={s.actions}>
        {busy ? (
          <View style={s.uploading}>
            <ActivityIndicator color={colors.primary} />
            <Txt variant="label" color={colors.onSurfaceVariant}>
              {t("teacherContent", "uploading")}
            </Txt>
          </View>
        ) : recording ? (
          <Button icon="stop" label={t("teacherContent", "stop")} onPress={onStop} />
        ) : (
          <>
            <Button
              variant="outlined"
              icon="mic"
              label={t("teacherContent", "record")}
              disabled={locked}
              onPress={onRecord}
            />
            <Button
              variant="text"
              icon="attach-file"
              label={t("teacherContent", "pickFile")}
              disabled={locked}
              onPress={onPick}
            />
          </>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  scroll: { padding: layout.gutter, paddingBottom: layout.scrollEnd, gap: layout.block },
  cardHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.lg },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  divider: { borderTopWidth: border.hairline, borderTopColor: colors.outlineVariant },
  question: { padding: spacing.lg, gap: spacing.md },
  questionHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  actions: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  cardActions: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  inlineAdd: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  input: {
    backgroundColor: colors.surfaceContainerLowest,
    borderWidth: border.hairline,
    borderColor: colors.outlineVariant,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: 15,
    color: colors.onSurface,
  },
  uploading: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
});
