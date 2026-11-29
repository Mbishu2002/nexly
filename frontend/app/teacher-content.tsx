import { useState } from "react";
import { ActivityIndicator, Platform, ScrollView, StyleSheet, View } from "react-native";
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
import { Button, Card, Chip, Icon, SectionHeader, Txt } from "@/components/ui";
import { api, useQuery } from "@/hooks/useApi";
import type { ContentQuestion, TeacherContent } from "@/lib/api/types";
import { pickDocument } from "@/lib/files";
import { useI18n } from "@/lib/i18n";
import { uploadFile, type LocalFile } from "@/lib/upload";
import { colors, radius } from "@/lib/theme";

/* The teacher's recorded content. Course lessons take a video picked from
 * the library; quiz questions take a clip recorded here (or an audio file).
 * Each upload goes straight to storage, then is attached to its lesson or
 * question, and the server returns the refreshed list. */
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

  const run = async (key: string, work: () => Promise<TeacherContent | null>) => {
    setError(null);
    setBusy(key);
    try {
      const next = await work();
      if (next) setContent(next);
    } catch {
      setError(t("teacherContent", "error"));
    } finally {
      setBusy(null);
    }
  };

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
              <Txt variant="caption" color={colors.error}>
                {error}
              </Txt>
            ) : null}

            {!c.courses.length && !c.quizzes.length ? (
              <Txt variant="body" color={colors.onSurfaceVariant}>
                {t("teacherContent", "empty")}
              </Txt>
            ) : null}

            {c.courses.length ? <SectionHeader title={t("teacherContent", "courses")} /> : null}
            {c.courses.map((course) => (
              <Card key={course.id} style={{ padding: 0, overflow: "hidden" }}>
                <View style={s.cardHead}>
                  <Txt variant="subheading" style={{ flex: 1 }}>
                    {course.title}
                  </Txt>
                  {!course.published ? <Chip label={t("teacherContent", "draft")} /> : null}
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
                  </View>
                ))}
              </Card>
            ))}

            {c.quizzes.length ? <SectionHeader title={t("teacherContent", "quizzes")} /> : null}
            {c.quizzes.map((quiz) => (
              <Card key={quiz.id} style={{ padding: 0, overflow: "hidden" }}>
                <View style={s.cardHead}>
                  <Txt variant="subheading">{quiz.title}</Txt>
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
                  />
                ))}
              </Card>
            ))}
          </ScrollView>
        )}
      </Loader>
    </SafeAreaView>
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
}: {
  question: ContentQuestion;
  busy: boolean;
  locked: boolean;
  recording: boolean;
  onRecord: () => void;
  onStop: () => void;
  onPick: () => void;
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
      </View>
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
            <Txt variant="caption" color={colors.onSurfaceVariant}>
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
  scroll: { padding: 16, paddingBottom: 40, gap: 16 },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 8, padding: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  divider: { borderTopWidth: 1, borderTopColor: colors.outlineVariant },
  question: { padding: 14, gap: 10 },
  questionHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  actions: { flexDirection: "row", alignItems: "center", gap: 8 },
  uploading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
    borderRadius: radius.md,
  },
});
