import { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useBack } from "@/components/AppBar";
import { LiveStage } from "@/components/LiveStage";
import { StageFrame, type Signal } from "@/components/StageFrame";
import { Avatar, Button, ConfirmDialog, Icon, IconButton, Txt, withFont, type IconName } from "@/components/ui";
import { api, useQuery } from "@/hooks/useApi";
import { errorText } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { colors, layout, radius, spacing, stage, type } from "@/lib/theme";
import type { ClassroomJoin, ClassroomSession, SessionNote } from "@/lib/api/types";

const REACTIONS = ["👏", "❤️", "👍"];
const light = colors.inverseOnSurface;
const dim = colors.outlineVariant;

const mmss = (total: number) => `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;

export default function Classroom() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const back = useBack("/lessons");
  const query = useQuery((o) => api.getClassroomSession(id, o), [id]);
  return (
    <SafeAreaView style={s.root} edges={["top", "bottom"]}>
      {query.data ? (
        <Room key={query.data.id} session={query.data} />
      ) : (
        <>
          <View style={s.bar}>
            <IconButton name="arrow-back" color={light} label={t("common", "back")} onPress={back} style={{ marginLeft: -11 }} />
          </View>
          <StageFrame>
            <Txt center color={light}>
              {query.error ? errorText(query.error, locale) : t("classroom", "connecting")}
            </Txt>
            {query.error ? <Button variant="text" tone="onDark" label={t("common", "retry")} onPress={query.refetch} style={{ alignSelf: "center" }} /> : null}
          </StageFrame>
        </>
      )}
    </SafeAreaView>
  );
}

/* The live lesson: the others on the stage, the words and notes under it. */
function Room({ session }: { session: ClassroomSession }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const teaching = session.role === "teacher";

  // Credentials are issued from 10 minutes before the start, to participants
  // only; otherwise the backend's reason is shown.
  const [join, setJoin] = useState<ClassroomJoin | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [problem, setProblem] = useState<"device" | "connection" | null>(null);
  const connect = useCallback(async () => {
    setJoinError(null);
    setProblem(null);
    try {
      setJoin(await api.joinClassroom(session.id, { locale }));
    } catch (e) {
      setJoinError(errorText(e, locale));
    }
    // Credentials do not depend on the UI language.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.id]);
  useEffect(() => void connect(), [connect]);

  const [elapsed, setElapsed] = useState(session.elapsedSeconds - session.startsInSeconds);
  useEffect(() => {
    const timer = setInterval(() => setElapsed((e) => Math.min(session.lengthSeconds, e + 1)), 1000);
    return () => clearInterval(timer);
  }, [session.lengthSeconds]);

  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [handUp, setHandUp] = useState(false);
  const [reacting, setReacting] = useState(false);
  const [leaving, setLeaving] = useState(false);

  // Android's back button asks first, like the red button.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setLeaving(true);
      return true;
    });
    return () => sub.remove();
  }, []);

  const sender = useRef<((x: Signal) => void) | null>(null);
  const [floating, setFloating] = useState<{ emoji: string; n: number } | null>(null);
  const float = useCallback((emoji: string) => setFloating((f) => ({ emoji, n: (f?.n ?? 0) + 1 })), []);
  useEffect(() => {
    if (!floating) return;
    const timer = setTimeout(() => setFloating(null), 1800);
    return () => clearTimeout(timer);
  }, [floating]);

  const other = teaching ? session.student : session.teacher;
  // A lesson seen to its end is ready for a review.
  const after: Href = teaching ? "/schedule" : elapsed >= session.lengthSeconds ? `/review/${session.id}` : `/lesson/${session.id}`;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={s.bar}>
        <Txt variant="subheading" numberOfLines={1} color={light} style={{ flex: 1 }}>
          {session.boardTitle || other}
        </Txt>
        <Txt variant="label" color={light}>
          {mmss(Math.max(0, elapsed))} / {mmss(session.lengthSeconds)}
        </Txt>
      </View>

      {join ? (
        <LiveStage
          join={join}
          micOn={micOn}
          camOn={camOn}
          handUp={handUp}
          facing={facing}
          waitingFor={other}
          selfName={t("classroom", "you")}
          sender={sender}
          onReaction={float}
          onError={setProblem}
        >
          {floating ? (
            <View key={floating.n} style={s.float} pointerEvents="none">
              <Txt variant="display">{floating.emoji}</Txt>
            </View>
          ) : null}
        </LiveStage>
      ) : (
        <StageFrame>
          <Avatar name={other} size={72} />
          <Txt center color={light}>
            {joinError ?? t("classroom", "connecting")}
          </Txt>
          {joinError ? <Button variant="text" tone="onDark" label={t("common", "retry")} onPress={connect} style={{ alignSelf: "center" }} /> : null}
        </StageFrame>
      )}
      {problem ? <Problem>{t("classroom", problem === "device" ? "deviceError" : "connectionError")}</Problem> : null}

      <Side session={session} />

      {reacting ? (
        <View style={s.controls}>
          {REACTIONS.map((e) => (
            <Pressable
              key={e}
              accessibilityRole="button"
              accessibilityLabel={e}
              style={s.control}
              onPress={() => {
                float(e);
                sender.current?.({ type: "reaction", emoji: e });
                setReacting(false);
              }}
            >
              <Txt variant="heading">{e}</Txt>
            </Pressable>
          ))}
        </View>
      ) : null}
      <View style={s.controls}>
        <Control icon={micOn ? "mic" : "mic-off"} off={!micOn} label={t("classroom", "microphone")} onPress={() => setMicOn((v) => !v)} />
        <Control icon={camOn ? "videocam" : "videocam-off"} off={!camOn} label={t("classroom", "camera")} onPress={() => setCamOn((v) => !v)} />
        <Control icon="cameraswitch" label={t("classroom", "switchCamera")} disabled={!camOn} onPress={() => setFacing((f) => (f === "user" ? "environment" : "user"))} />
        <Control
          icon="front-hand"
          lit={handUp}
          disabled={!join}
          label={t("classroom", handUp ? "raised" : "raise")}
          onPress={() => {
            setHandUp(!handUp);
            sender.current?.({ type: "hand", up: !handUp });
          }}
        />
        <Control icon="add-reaction" lit={reacting} disabled={!join} label={t("classroom", "react")} onPress={() => setReacting((v) => !v)} />
        <Pressable onPress={() => setLeaving(true)} accessibilityRole="button" accessibilityLabel={t("classroom", "leave")} style={[s.control, s.end]}>
          <Icon name="call-end" size={24} color={colors.onError} />
        </Pressable>
      </View>

      <ConfirmDialog
        open={leaving}
        title={t("classroom", "leaveTitle")}
        body={t("classroom", "leaveBody")}
        confirm={t("classroom", "leave")}
        keep={t("classroom", "stay")}
        onClose={() => setLeaving(false)}
        onConfirm={() => {
          setLeaving(false);
          router.replace(after);
        }}
      />
    </KeyboardAvoidingView>
  );
}

/** The lesson's words, how to say the main one, and everyone's notes. */
function Side({ session }: { session: ClassroomSession }) {
  const { t, locale } = useI18n();
  const [notes, setNotes] = useState<SessionNote[]>(session.notes);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const guide = session.phoneticGuide;

  const send = async () => {
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    setError(null);
    try {
      setNotes((await api.addClassroomNote({ sessionId: session.id, text }, { locale })).notes);
    } catch (e) {
      setDraft(text);
      setError(errorText(e, locale));
    }
  };

  return (
    <>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={s.side} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {session.vocab.length ? (
          <View style={{ gap: spacing.sm }}>
            <Txt variant="subheading" color={light}>
              {t("classroom", "words")}
            </Txt>
            {session.vocab.map((v) => (
              <View key={v.word}>
                <Txt color={light}>
                  <Txt bold color={light}>
                    {v.word}
                  </Txt>{" "}
                  {v.gloss}
                </Txt>
                {v.word === guide.target && guide.ipa ? (
                  <Txt variant="label" color={dim}>
                    [{guide.ipa}] {guide.hint}
                  </Txt>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}
        <View style={{ gap: spacing.sm }}>
          <Txt variant="subheading" color={light}>
            {t("classroom", "notesTitle")}
          </Txt>
          {notes.length === 0 ? (
            <Txt variant="label" color={dim}>
              {t("classroom", "noNotes")}
            </Txt>
          ) : null}
          {notes.map((n, i) => (
            <View key={i}>
              <Txt variant="label" color={dim}>
                {n.author}
              </Txt>
              <Txt color={light}>{n.text}</Txt>
            </View>
          ))}
        </View>
      </ScrollView>
      {error ? <Problem>{error}</Problem> : null}
      <View style={s.composer}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          maxLength={2000}
          placeholder={t("classroom", "notePlaceholder")}
          accessibilityLabel={t("classroom", "notePlaceholder")}
          placeholderTextColor={dim}
          onSubmitEditing={send}
          returnKeyType="send"
          style={withFont(s.input)}
        />
        <IconButton name="send" size={20} color={light} disabled={!draft.trim()} label={t("common", "send")} onPress={send} />
      </View>
    </>
  );
}

function Problem({ children }: { children: string }) {
  return (
    <View style={s.problem} accessibilityRole="alert">
      <Icon name="error-outline" size={20} color={colors.errorContainer} />
      <Txt variant="label" color={colors.errorContainer} style={{ flex: 1 }}>
        {children}
      </Txt>
    </View>
  );
}

function Control({
  icon,
  label,
  onPress,
  off,
  lit,
  disabled,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  /** Turned off: shown inverted, with the slashed icon. */
  off?: boolean;
  lit?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled), selected: Boolean(lit) }}
      style={[s.control, off && { backgroundColor: light }, lit && { backgroundColor: colors.secondaryContainer }, disabled && { opacity: 0.4 }]}
    >
      <Icon name={icon} size={24} color={off || lit ? colors.onSurface : light} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.inverseSurface },
  bar: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: layout.gutter, height: layout.appBarHeight },
  float: { position: "absolute", top: spacing.lg, alignSelf: "center" },
  side: { padding: layout.gutter, gap: spacing.xl },
  problem: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: layout.gutter, paddingVertical: spacing.sm },
  composer: { flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingLeft: layout.gutter, paddingRight: spacing.sm },
  input: { flex: 1, height: layout.hitTarget, paddingHorizontal: spacing.lg, borderRadius: radius.pill, backgroundColor: stage.raised, color: light, fontSize: type.body.fontSize },
  controls: { flexDirection: "row", justifyContent: "center", gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.md },
  control: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: stage.raised },
  end: { backgroundColor: colors.error },
});
