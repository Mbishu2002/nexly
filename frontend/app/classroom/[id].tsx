import { useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Avatar, Icon, Txt, type IconName, withFont } from "@/components/ui";
import { Loader } from "@/components/Screen";
import { LiveStage } from "@/components/LiveStage";
import { api, useQuery } from "@/hooks/useApi";
import { useI18n } from "@/lib/i18n";
import { colors, radius, spacing, layout, border, stage } from "@/lib/theme";
import type { ClassroomJoin, SessionNote } from "@/lib/api/types";

function mmss(total: number) {
  const m = Math.floor(total / 60);
  const sec = total % 60;
  return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

export default function Classroom() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t, locale } = useI18n();
  const query = useQuery((o) => api.getClassroomSession(id, o), [id]);

  // LiveKit credentials. The backend only issues them from 10 minutes before
  // the start, and only to the lesson's participants; its reason is shown.
  const [join, setJoin] = useState<ClassroomJoin | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    setJoinError(null);
    api
      .joinClassroom(id, { locale })
      .then((j) => !cancelled && setJoin(j))
      .catch((e: unknown) => !cancelled && setJoinError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
    // Credentials do not depend on the UI language; fetch once per lesson.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const [elapsed, setElapsed] = useState<number | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [handRaised, setHandRaised] = useState(false);
  const [reaction, setReaction] = useState<string | null>(null);
  const [savedNotes, setSavedNotes] = useState<SessionNote[] | null>(null);
  const [noteError, setNoteError] = useState(false);
  const [boardOpen, setBoardOpen] = useState(true);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [draft, setDraft] = useState("");
  const [activeWord, setActiveWord] = useState<string | null>(null);
  const reactionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const session = query.data;

  // Seed the clock from the server, then run it locally.
  useEffect(() => {
    if (session && elapsed === null) setElapsed(session.elapsedSeconds);
  }, [session, elapsed]);

  useEffect(() => {
    if (elapsed === null || !session) return;
    const timer = setInterval(
      () => setElapsed((e) => (e === null ? e : Math.min(session.lengthSeconds, e + 1))),
      1000,
    );
    return () => clearInterval(timer);
  }, [elapsed === null, session?.lengthSeconds]);

  useEffect(
    () => () => {
      if (reactionTimer.current) clearTimeout(reactionTimer.current);
    },
    [],
  );

  const react = (emoji: string) => {
    setReaction(emoji);
    if (reactionTimer.current) clearTimeout(reactionTimer.current);
    reactionTimer.current = setTimeout(() => setReaction(null), 1800);
  };

  return (
    <SafeAreaView style={s.root} edges={["top"]}>
      <Loader query={query}>
        {(data) => {
          const notes = savedNotes ?? data.notes;
          const word = activeWord ?? data.phoneticGuide.target;

          const send = async () => {
            const text = draft.trim();
            if (!text) return;
            setDraft("");
            setNoteError(false);
            try {
              const next = await api.addClassroomNote({ sessionId: data.id, text }, { locale });
              setSavedNotes(next.notes);
            } catch {
              setDraft(text);
              setNoteError(true);
            }
          };

          return (
            <>
              <View style={s.appbar}>
                <Pressable hitSlop={8} onPress={() => router.back()}>
                  <Icon name="arrow-back" size={22} color={colors.inverseOnSurface} />
                </Pressable>
                <Txt variant="heading" color={colors.inverseOnSurface} style={{ flex: 1 }}>
                  {t("classroom", "title")}
                </Txt>
              </View>

              <View style={s.statusBar}>
                <Txt variant="micro" color={colors.inverseOnSurface}>
                  {mmss(elapsed ?? data.elapsedSeconds)} / {mmss(data.lengthSeconds)}
                </Txt>
                <View style={s.statusRight}>
                  <Icon name="signal-cellular-alt" size={14} color={colors.tertiaryFixedDim} />
                  <Txt variant="caption" color={colors.tertiaryFixedDim}>
                    {data.latency}
                  </Txt>
                </View>
              </View>

              <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === "ios" ? "padding" : undefined}
              >
                <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
                  {/* Video stage: LiveKit tracks once the join call succeeds. */}
                  {join ? (
                    <View style={{ marginHorizontal: spacing.lg }}>
                    <LiveStage
                      join={join}
                      micOn={micOn}
                      camOn={camOn}
                      facing={facing}
                      remoteName={data.teacher}
                      selfName={t("classroom", "you")}
                    >
                      {reaction ? (
                        <View style={s.reactionFloat}>
                          <Txt variant="display">{reaction}</Txt>
                        </View>
                      ) : null}
                    </LiveStage>
                    </View>
                  ) : (
                    <View style={s.stage}>
                      <Avatar name={data.teacher} size={64} />
                      <Txt
                        variant="label"
                        color={colors.inverseOnSurface}
                        style={{ textAlign: "center", paddingHorizontal: spacing.xl }}
                      >
                        {joinError ?? t("classroom", "connecting")}
                      </Txt>
                    </View>
                  )}

                  {/* Shared whiteboard — the teaching surface. */}
                  {boardOpen ? (
                  <View style={s.board}>
                    <View style={s.boardHead}>
                      <Icon name="draw" size={16} color={colors.onSurfaceVariant} />
                      <Txt variant="micro" style={{ flex: 1 }}>
                        {data.boardTitle}
                      </Txt>
                      <View style={s.boardTag}>
                        <Icon name="volume-up" size={12} color={colors.onPrimaryFixed} />
                        <Txt variant="micro" color={colors.onPrimaryFixed}>
                          {t("classroom", "phonetics")}
                        </Txt>
                      </View>
                    </View>

                    <View style={s.vocab}>
                      {data.vocab.map((v) => {
                        const on = word === v.word;
                        return (
                          <Pressable
                            key={v.word}
                            onPress={() => setActiveWord(v.word)}
                            style={({ pressed }) => [
                              s.vocabRow,
                              on && s.vocabRowOn,
                              pressed && { opacity: 0.8 },
                            ]}
                          >
                            <Txt
                              variant="subheading"
                              color={on ? colors.onPrimaryFixed : colors.onSurface}
                            >
                              {v.word}
                            </Txt>
                            <Txt
                              variant="caption"
                              color={colors.onSurfaceVariant}
                              style={{ flex: 1 }}
                            >
                              ({v.gloss})
                            </Txt>
                            <Icon
                              name="volume-up"
                              size={16}
                              color={on ? colors.primary : colors.onSurfaceVariant}
                            />
                          </Pressable>
                        );
                      })}
                    </View>

                    {word === data.phoneticGuide.target ? (
                      <View style={s.guide}>
                        <Txt variant="micro" color={colors.onTertiaryFixed}>
                          {t("classroom", "guideTitle")}
                        </Txt>
                        <Txt variant="subheading" color={colors.onTertiaryFixed}>
                          {data.phoneticGuide.ipa}
                        </Txt>
                        <Txt
                          variant="caption"
                          color={colors.onTertiaryFixedVariant}
                        >
                          {data.phoneticGuide.hint}
                        </Txt>
                      </View>
                    ) : null}
                  </View>
                  ) : null}

                  <View style={s.reactions}>
                    {["👏", "❤️", "✅"].map((e) => (
                      <Pressable key={e} onPress={() => react(e)} style={s.reactionBtn}>
                        <Txt variant="heading">{e}</Txt>
                      </Pressable>
                    ))}
                    <Pressable
                      onPress={() => setHandRaised((v) => !v)}
                      style={[s.raise, handRaised && s.raiseOn]}
                    >
                      <Icon
                        name="front-hand"
                        size={17}
                        color={handRaised ? colors.onSecondary : colors.onSurfaceVariant}
                      />
                      <Txt
                        variant="micro"
                        color={handRaised ? colors.onSecondary : colors.onSurfaceVariant}
                      >
                        {handRaised ? t("classroom", "raised") : t("classroom", "raise")}
                      </Txt>
                    </Pressable>
                  </View>

                  <View style={s.notes}>
                    <View style={s.notesHead}>
                      <Icon name="sticky-note-2" size={16} color={colors.onSurfaceVariant} />
                      <Txt variant="micro" style={{ flex: 1 }}>
                        {t("classroom", "notesTitle")}
                      </Txt>
                      <Txt variant="caption" color={colors.tertiary}>
                        {t("classroom", "autosaved")}
                      </Txt>
                    </View>

                    {notes.map((n, i) => (
                      <View key={i} style={s.note}>
                        <Avatar name={n.from === "me" ? data.student : data.teacher} size={28} />
                        <View style={{ flex: 1, gap: spacing.xxs }}>
                          <Txt variant="micro" color={colors.onSurfaceVariant}>
                            {n.author}
                          </Txt>
                          <Txt variant="caption">
                            {n.text}
                          </Txt>
                        </View>
                      </View>
                    ))}
                  </View>
                </ScrollView>

                <SafeAreaView edges={["bottom"]} style={s.bottom}>
                  {noteError ? (
                    <Txt variant="micro" color={colors.errorContainer} style={{ paddingHorizontal: spacing.xs }}>
                      {t("settings", "saveError")}
                    </Txt>
                  ) : null}
                  <View style={s.composer}>
                    <TextInput
                      value={draft}
                      onChangeText={setDraft}
                      placeholder={t("classroom", "notePlaceholder")}
                      placeholderTextColor={colors.onSurfaceVariant}
                      style={withFont(s.composerInput)}
                      onSubmitEditing={send}
                      returnKeyType="send"
                    />
                    <Pressable onPress={send} style={s.send} hitSlop={6}>
                      <Icon name="send" size={17} color={colors.onPrimary} />
                    </Pressable>
                  </View>

                  <View style={s.controls}>
                    <ControlButton
                      icon={micOn ? "mic" : "mic-off"}
                      active={micOn}
                      onPress={() => setMicOn((v) => !v)}
                    />
                    <ControlButton
                      icon={camOn ? "videocam" : "videocam-off"}
                      active={camOn}
                      onPress={() => setCamOn((v) => !v)}
                    />
                    <ControlButton
                      icon="border-color"
                      active={boardOpen}
                      onPress={() => setBoardOpen((v) => !v)}
                    />
                    <ControlButton
                      icon="cameraswitch"
                      active={facing === "environment"}
                      onPress={() => camOn && setFacing((f) => (f === "user" ? "environment" : "user"))}
                    />
                    <Pressable
                      onPress={() => router.replace(`/review/${data.id}`)}
                      style={s.endCall}
                      hitSlop={6}
                    >
                      <Icon name="call-end" size={22} color={colors.onError} />
                    </Pressable>
                  </View>
                </SafeAreaView>
              </KeyboardAvoidingView>
            </>
          );
        }}
      </Loader>
    </SafeAreaView>
  );
}

function ControlButton({
  icon,
  active,
  onPress,
}: {
  icon: IconName;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[s.control, !active && s.controlOff]} hitSlop={6}>
      <Icon name={icon} size={21} color={active ? colors.inverseOnSurface : colors.onSurfaceVariant} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.inverseSurface },
  appbar: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: layout.gutter, height: layout.appBarHeight },
  rec: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.error,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  recDot: { width: 7, height: 7, borderRadius: radius.pill, backgroundColor: colors.onError },

  statusBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  statusRight: { flexDirection: "row", alignItems: "center", gap: spacing.xs },

  scroll: { paddingBottom: spacing.lg, gap: layout.block },

  stage: {
    marginHorizontal: spacing.lg,
    height: 220,
    borderRadius: radius.xl,
    backgroundColor: stage.surface,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  remoteTile: { alignItems: "center", gap: spacing.sm },
  tileBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.tertiaryFixedDim,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
  },
  selfTile: {
    position: "absolute",
    right: 10,
    bottom: 10,
    width: 76,
    height: 96,
    borderRadius: radius.md,
    backgroundColor: stage.raised,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    borderWidth: border.hairline,
    borderColor: stage.outline,
  },
  selfLabel: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  reactionFloat: { position: "absolute", top: 16, alignSelf: "center" },

  board: {
    marginHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.md,
  },
  boardHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  boardTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.primaryFixed,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  vocab: { gap: spacing.sm },
  vocabRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  vocabRowOn: { backgroundColor: colors.primaryFixed },
  guide: { gap: spacing.xxs, backgroundColor: colors.tertiaryFixed, borderRadius: radius.md, padding: spacing.md },

  reactions: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg },
  reactionBtn: {
    width: 44,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainerLow,
    alignItems: "center",
    justifyContent: "center",
  },
  raise: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    height: 40,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainerLow,
    marginLeft: "auto",
  },
  raiseOn: { backgroundColor: colors.secondaryContainer },

  notes: {
    marginHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.md,
  },
  notesHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  note: { flexDirection: "row", gap: spacing.md, alignItems: "flex-start" },

  bottom: { borderTopWidth: border.hairline, borderTopColor: stage.outline, gap: spacing.md, paddingTop: spacing.md },
  composer: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg },
  composerInput: {
    flex: 1,
    backgroundColor: stage.raised,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    fontSize: 15,
    color: colors.inverseOnSurface,
  },
  send: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryContainer,
    alignItems: "center",
    justifyContent: "center",
  },

  controls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    paddingBottom: spacing.sm,
  },
  control: {
    width: 46,
    height: 46,
    borderRadius: radius.pill,
    backgroundColor: stage.raised,
    alignItems: "center",
    justifyContent: "center",
  },
  controlOff: { backgroundColor: colors.surfaceContainerHighest },
  endCall: {
    width: 58,
    height: 46,
    borderRadius: radius.pill,
    backgroundColor: colors.error,
    alignItems: "center",
    justifyContent: "center",
  },
});
