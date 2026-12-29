import { Fragment, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { AppBar } from "@/components/AppBar";
import { MoreMenu, type MenuItem } from "@/components/MoreMenu";
import { Loader } from "@/components/Screen";
import { Avatar, Button, ConfirmDialog, Empty, ErrorNote, Icon, IconButton, Txt, withFont, type IconName } from "@/components/ui";
import { api, useMutation, useQuery } from "@/hooks/useApi";
import { dayLabel } from "@/lib/dates";
import { errorText } from "@/lib/errors";
import { ATTACHMENT_TYPES, openAsset, pickDocument } from "@/lib/files";
import { useI18n } from "@/lib/i18n";
import { lastSpace } from "@/lib/space";
import { border, colors, layout, radius, spacing, stage, type } from "@/lib/theme";
import { uploadFile } from "@/lib/upload";
import type { Thread } from "@/lib/api/types";

/* A conversation is a stack route, not a tab: it wants the full height for
 * the messages and the keyboard, without a tab bar under the composer. */
export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const query = useQuery((o) => api.getThread(id, o), [id]);
  // After sending, the server's answer is newer than what was first loaded.
  const [latest, setLatest] = useState<Thread | null>(null);
  const refresh = () => {
    setLatest(null);
    query.refetch();
  };
  const fallback: Href = lastSpace() === "teacher" ? "/inbox" : "/messages";

  return (
    <SafeAreaView style={s.root} edges={["top"]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Loader query={query} skeleton="chat" page bar>
          {(data) => {
            const thread = latest ?? data;
            if (!thread) {
              return (
                <>
                  <AppBar fallback={fallback} />
                  <Empty icon="forum">{t("messages", "empty")}</Empty>
                </>
              );
            }
            return (
              <>
                <Head thread={thread} fallback={fallback} onChange={refresh} />
                <Log thread={thread} />
                <Composer thread={thread} onSent={setLatest} onChange={refresh} />
              </>
            );
          }}
        </Loader>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Head({ thread, fallback, onChange }: { thread: Thread; fallback: Href; onChange: () => void }) {
  const { t, fill, locale } = useI18n();
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const block = useMutation(async (id: string) => {
    await api.blockFromThread(id);
    return true;
  });
  const person: Href = thread.asTeacher ? `/student/${thread.studentId}` : `/teacher/${thread.teacherId}`;
  const items: MenuItem[] = [
    { icon: "person-outline", label: t("messages", thread.asTeacher ? "viewLearner" : "viewTeacher"), to: person },
    ...(thread.asTeacher || thread.blocked ? [] : [{ icon: "event" as const, label: t("messages", "book"), to: `/book/${thread.teacherId}` as Href }]),
    { icon: "flag", label: t("messages", "report"), to: `/report/chat/${thread.id}` },
    ...(thread.blockedByMe ? [] : [{ icon: "block" as const, label: t("messages", "block"), danger: true, onPress: () => setAsking(true) }]),
  ];
  return (
    <>
      <AppBar fallback={fallback} trailing={<MoreMenu title={thread.name} items={items} />}>
        <Pressable onPress={() => router.push(person)} accessibilityRole="link" style={s.person}>
          <Avatar name={thread.name} uri={thread.avatar} size={36} />
          <Txt variant="subheading" numberOfLines={1} style={{ flex: 1 }}>
            {thread.name}
          </Txt>
        </Pressable>
      </AppBar>
      <ConfirmDialog
        open={asking}
        title={fill(t("messages", "blockTitle"), { name: thread.name })}
        body={t("messages", "blockBody")}
        confirm={t("messages", "block")}
        keep={t("common", "cancel")}
        busy={block.pending}
        error={block.error ? errorText(block.error, locale) : null}
        onClose={() => setAsking(false)}
        onConfirm={async () => {
          if (!(await block.run(thread.id))) return;
          setAsking(false);
          onChange();
        }}
      />
    </>
  );
}

function Log({ thread }: { thread: Thread }) {
  const { t, locale } = useI18n();
  const box = useRef<ScrollView>(null);
  return (
    <ScrollView
      ref={box}
      style={{ flex: 1 }}
      contentContainerStyle={s.log}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      // Keeps the newest message in view, on arrival and when the keyboard opens.
      onContentSizeChange={() => box.current?.scrollToEnd({ animated: false })}
      onLayout={() => box.current?.scrollToEnd({ animated: false })}
    >
      {thread.messages.length === 0 ? (
        <Txt variant="label" muted center>
          {t("messages", "emptyThread")}
        </Txt>
      ) : null}
      {thread.messages.map((m, i) => {
        const me = m.from === "me";
        const fg = me ? colors.onPrimary : colors.onSurface;
        return (
          <Fragment key={i}>
            {m.day !== thread.messages[i - 1]?.day ? (
              <Txt variant="label" muted center>
                {dayLabel(m.day, locale)}
              </Txt>
            ) : null}
            <View style={[s.bubble, me ? s.mine : s.theirs]}>
              {m.attachment ? (
                <Pressable onPress={() => openAsset(m.attachment!.assetId).catch(() => {})} accessibilityRole="button" style={[s.file, me && { backgroundColor: stage.overlay }]}>
                  <Icon name={fileIcon(m.attachment.contentType)} size={18} color={me ? colors.onPrimary : colors.primary} />
                  <Txt variant="label" numberOfLines={1} color={fg} style={{ flexShrink: 1 }}>
                    {m.attachment.name}
                  </Txt>
                </Pressable>
              ) : null}
              {m.text ? <Txt color={fg}>{m.text}</Txt> : null}
              <Txt variant="micro" color={me ? colors.primaryFixedDim : colors.onSurfaceVariant}>
                {m.clock}
              </Txt>
            </View>
          </Fragment>
        );
      })}
    </ScrollView>
  );
}

function Composer({ thread, onSent, onChange }: { thread: Thread; onSent: (t: Thread) => void; onChange: () => void }) {
  const { t, fill, locale } = useI18n();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState("");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const unblock = useMutation(async (id: string) => {
    await api.unblock(id);
    return true;
  });
  const pad = { paddingBottom: insets.bottom + spacing.md };

  if (thread.blocked) {
    return (
      <View style={[s.foot, pad]}>
        <View style={s.composer}>
          <Txt variant="label" muted style={{ flex: 1 }}>
            {thread.blockedByMe ? fill(t("messages", "blockedByMe"), { name: thread.name }) : t("messages", "blockedOther")}
          </Txt>
          {thread.blockedByMe ? (
            <Button
              variant="text"
              busy={unblock.pending}
              label={t("blocked", "unblock")}
              onPress={async () => {
                if (await unblock.run(thread.personId)) onChange();
              }}
            />
          ) : null}
        </View>
        {unblock.error ? <ErrorNote>{errorText(unblock.error, locale)}</ErrorNote> : null}
      </View>
    );
  }

  const send = async () => {
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    setError(null);
    try {
      onSent(await api.sendMessage(thread.id, text, { locale }));
    } catch (e) {
      setDraft(text);
      setError(errorText(e, locale));
    }
  };

  // Pick, upload straight to storage, then send as a message, with any typed
  // text as its caption.
  const attach = async () => {
    setError(null);
    const file = await pickDocument(ATTACHMENT_TYPES).catch(() => null);
    if (!file) return;
    const text = draft.trim();
    setUploading(true);
    try {
      const asset = await uploadFile("message_attachment", file);
      onSent(await api.sendMessage(thread.id, text, { locale }, { assetId: asset.id, name: file.filename }));
      setDraft("");
    } catch {
      setError(t("messages", "attachError"));
    } finally {
      setUploading(false);
    }
  };

  const empty = !draft.trim();
  return (
    <View style={[s.foot, pad]}>
      {error ? (
        <ErrorNote>{error}</ErrorNote>
      ) : uploading ? (
        <Txt variant="label" muted>
          {t("messages", "uploading")}
        </Txt>
      ) : null}
      <View style={s.composer}>
        {uploading ? (
          <ActivityIndicator color={colors.primary} style={{ width: layout.hitTarget }} />
        ) : (
          <IconButton name="attach-file" color={colors.onSurfaceVariant} label={t("messages", "attach")} onPress={attach} style={{ marginLeft: -11 }} />
        )}
        <TextInput
          value={draft}
          onChangeText={setDraft}
          multiline
          numberOfLines={1}
          placeholder={t("messages", "placeholder")}
          accessibilityLabel={t("messages", "placeholder")}
          placeholderTextColor={colors.onSurfaceVariant}
          style={withFont(s.input)}
        />
        <Pressable
          onPress={send}
          disabled={empty}
          accessibilityRole="button"
          accessibilityLabel={t("common", "send")}
          accessibilityState={{ disabled: empty }}
          style={[s.send, !empty && { backgroundColor: colors.primary }]}
        >
          <Icon name="send" size={18} color={empty ? colors.onSurfaceVariant : colors.onPrimary} />
        </Pressable>
      </View>
    </View>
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
  person: { flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: layout.hitTarget },
  log: { padding: spacing.lg, gap: spacing.md, flexGrow: 1 },
  bubble: { maxWidth: "80%", gap: spacing.xs, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderRadius: radius.lg },
  mine: { alignSelf: "flex-end", backgroundColor: colors.primary, borderBottomRightRadius: radius.xs },
  theirs: { alignSelf: "flex-start", backgroundColor: colors.surfaceContainerHigh, borderBottomLeftRadius: radius.xs },
  file: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.sm, borderRadius: radius.sm, backgroundColor: colors.surfaceContainerLowest },
  foot: { gap: spacing.sm, paddingHorizontal: layout.gutter, paddingTop: spacing.md, backgroundColor: colors.surface, borderTopWidth: border.hairline, borderTopColor: colors.outlineVariant },
  composer: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  input: { flex: 1, minHeight: layout.hitTarget, maxHeight: 120, paddingHorizontal: spacing.lg, paddingVertical: 11, borderRadius: 22, backgroundColor: colors.surfaceContainer, color: colors.onSurface, fontSize: type.body.fontSize },
  send: { width: layout.hitTarget, height: layout.hitTarget, borderRadius: layout.hitTarget / 2, alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceContainer },
});
