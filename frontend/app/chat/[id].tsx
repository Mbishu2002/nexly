import { useState } from "react";
import {
  ActivityIndicator,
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
import { api, useQuery } from "@/hooks/useApi";
import { useI18n } from "@/lib/i18n";
import { colors, radius, spacing, layout, border, stage } from "@/lib/theme";
import type { Thread } from "@/lib/api/types";
import { ATTACHMENT_TYPES, openAsset, pickDocument } from "@/lib/files";
import { uploadFile } from "@/lib/upload";

/* A conversation is a stack route, NOT a tab.
 *
 * Living outside the (tabs) group is what hides the bottom tab bar: a chat
 * wants the full height for the thread and keyboard, and the composer would
 * otherwise sit on top of the tab bar. Same reason the list stays a tab and
 * only the conversation pushes. */
export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t, locale } = useI18n();

  const query = useQuery((o) => api.getThread(id, o), [id]);
  // Writes replace the server copy locally so the thread updates immediately.
  const [override, setOverride] = useState<Thread | null>(null);
  const [draft, setDraft] = useState("");

  // The camera icon opens the next lesson with this teacher, or booking when
  // none is scheduled. The room itself is only joinable near the start time.
  const openLesson = async (teacherId: string) => {
    const upcoming = await api.listUpcomingLessons({ locale }).catch(() => []);
    const next = upcoming.find((l) => l.teacherId === teacherId);
    router.push(next ? `/lesson/${next.id}` : `/book/${teacherId}`);
  };

  const [uploading, setUploading] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const send = async (thread: Thread) => {
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    setSendError(null);
    try {
      setOverride(await api.sendMessage(thread.id, text, { locale }));
    } catch (e) {
      setDraft(text);
      setSendError(e instanceof Error ? e.message : String(e));
    }
  };

  // Pick, upload straight to storage, then send as a message (with any
  // typed text as its caption).
  const attach = async (thread: Thread) => {
    setSendError(null);
    const file = await pickDocument(ATTACHMENT_TYPES).catch(() => null);
    if (!file) return;
    setUploading(true);
    try {
      const asset = await uploadFile("message_attachment", file);
      const text = draft.trim();
      setDraft("");
      setOverride(
        await api.sendMessage(thread.id, text, { locale }, { assetId: asset.id, name: file.filename }),
      );
    } catch {
      setSendError(t("messages", "attachError"));
    } finally {
      setUploading(false);
    }
  };

  return (
    <SafeAreaView style={s.root} edges={["top"]}>
      <Loader query={query}>
        {(fetched) => {
          if (!fetched) {
            return (
              <View style={s.missing}>
                <Icon name="forum" size={28} color={colors.onSurfaceVariant} />
                <Txt variant="label" color={colors.onSurfaceVariant}>
                  {t("messages", "empty")}
                </Txt>
              </View>
            );
          }
          const thread = override ?? fetched;

          return (
            <>
              <View style={s.appbar}>
                <Pressable hitSlop={8} onPress={() => router.back()}>
                  <Icon name="arrow-back" size={22} />
                </Pressable>
                <Avatar name={thread.name} uri={thread.avatar} size={34} />
                <View style={{ flex: 1 }}>
                  <Txt variant="subheading" numberOfLines={1}>
                    {thread.name}
                  </Txt>
                  <Txt variant="caption" color={colors.tertiary}>
                    {t("messages", "online")}
                  </Txt>
                </View>
                <Pressable hitSlop={8} onPress={() => openLesson(thread.teacherId)}>
                  <Icon name="videocam" size={22} color={colors.primary} />
                </Pressable>
              </View>

              <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === "ios" ? "padding" : undefined}
              >
                <ScrollView contentContainerStyle={s.thread} showsVerticalScrollIndicator={false}>
                  {thread.messages.map((m, i) => (
                    <View key={i} style={[s.bubbleRow, m.from === "me" && s.bubbleRowMe]}>
                      <View style={[s.bubble, m.from === "me" ? s.bubbleMe : s.bubbleThem]}>
                        {m.attachment ? (
                          <Pressable
                            onPress={() => openAsset(m.attachment!.assetId).catch(() => {})}
                            style={[s.file, m.from === "me" && s.fileMe]}
                          >
                            <Icon
                              name={fileIcon(m.attachment.contentType)}
                              size={18}
                              color={m.from === "me" ? colors.onPrimary : colors.primary}
                            />
                            <Txt
                              variant="label"
                              numberOfLines={1}
                              color={m.from === "me" ? colors.onPrimary : colors.onSurface}
                              style={{ flexShrink: 1 }}
                            >
                              {m.attachment.name}
                            </Txt>
                          </Pressable>
                        ) : null}
                        {m.text ? (
                          <Txt
                            variant="body"
                            color={m.from === "me" ? colors.onPrimary : colors.onSurface}
                          >
                            {m.text}
                          </Txt>
                        ) : null}
                        <Txt
                          variant="caption"
                          color={m.from === "me" ? colors.primaryFixedDim : colors.onSurfaceVariant}
                          style={{ marginTop: spacing.xs }}
                        >
                          {m.time}
                        </Txt>
                      </View>
                    </View>
                  ))}
                </ScrollView>

                <SafeAreaView edges={["bottom"]} style={s.composer}>
                  {sendError || uploading ? (
                    <Txt
                      variant="micro"
                      color={sendError ? colors.error : colors.onSurfaceVariant}
                      style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm }}
                    >
                      {sendError ?? t("messages", "uploading")}
                    </Txt>
                  ) : null}
                  <View style={s.composerInner}>
                    <Pressable
                      hitSlop={8}
                      disabled={uploading}
                      onPress={() => attach(thread)}
                      accessibilityLabel={t("messages", "attach")}
                    >
                      {uploading ? (
                        <ActivityIndicator size="small" color={colors.primary} />
                      ) : (
                        <Icon name="attach-file" size={20} color={colors.onSurfaceVariant} />
                      )}
                    </Pressable>
                    <TextInput
                      value={draft}
                      onChangeText={setDraft}
                      placeholder={t("messages", "placeholder")}
                      placeholderTextColor={colors.onSurfaceVariant}
                      style={withFont(s.composerInput)}
                      onSubmitEditing={() => send(thread)}
                      returnKeyType="send"
                    />
                    <Pressable onPress={() => send(thread)} style={s.send} hitSlop={6}>
                      <Icon name="send" size={18} color={colors.onPrimary} />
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

function fileIcon(contentType: string): IconName {
  if (contentType === "application/pdf") return "picture-as-pdf";
  if (contentType.startsWith("image/")) return "image";
  if (contentType.startsWith("audio/")) return "headphones";
  return "insert-drive-file";
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  appbar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: layout.gutter,
    height: layout.appBarHeight,
    borderBottomWidth: border.hairline,
    borderBottomColor: colors.outlineVariant,
  },
  missing: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.sm },
  thread: { padding: spacing.lg, gap: spacing.md },
  bubbleRow: { flexDirection: "row" },
  bubbleRowMe: { justifyContent: "flex-end" },
  bubble: { maxWidth: "80%", borderRadius: radius.lg, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  bubbleThem: { backgroundColor: colors.surfaceContainerHigh, borderBottomLeftRadius: radius.xs },
  bubbleMe: { backgroundColor: colors.primary, borderBottomRightRadius: radius.xs },
  file: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.xs,
  },
  fileMe: { backgroundColor: stage.overlay },
  composer: { borderTopWidth: border.hairline, borderTopColor: colors.outlineVariant },
  composerInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  composerInput: {
    flex: 1,
    backgroundColor: colors.surfaceContainer,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    fontSize: 15,
    color: colors.onSurface,
  },
  send: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
});
