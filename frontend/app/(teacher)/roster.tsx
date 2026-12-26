import { useState } from "react";
import { Pressable, ScrollView, Share, StyleSheet, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Avatar,
  Button,
  Card,
  Chip,
  Icon,
  ProgressBar,
  SectionHeader,
  Txt, withFont } from "@/components/ui";
import { Loader } from "@/components/Screen";
import TeacherHeader from "@/components/TeacherHeader";
import { api, useQuery } from "@/hooks/useApi";
import { useI18n } from "@/lib/i18n";
import { colors, radius, spacing, layout, border } from "@/lib/theme";
import type { RosterStatus } from "@/lib/api/types";

const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL || "https://nexly.app";

const statusTone: Record<RosterStatus, "primary" | "secondary" | "tertiary" | "neutral"> = {
  active: "tertiary",
  pending: "secondary",
  new: "primary",
  inactive: "neutral",
};

export default function TeacherRoster() {
  const { t, locale } = useI18n();
  const router = useRouter();

  // Straight into the conversation when one exists, else the learner file
  // (which has its own message button once a thread starts).
  const openChat = async (learnerId: string) => {
    const detail = await api.getLearner(learnerId, { locale }).catch(() => null);
    router.push(detail?.threadId ? `/chat/${detail.threadId}` : `/student/${learnerId}`);
  };
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState(false);

  const profile = useQuery((o) => api.getTeacherProfile(o));
  const filters = useQuery((o) => api.listRosterFilters(o));
  // The public profile on the website, where new learners sign up and book.
  const inviteLink = profile.data ? `${WEB_URL}/t/${profile.data.id}` : null;
  const learners = useQuery((o) => api.listLearners({ ...o, status: filter, query }), [filter, query]);
  const resources = useQuery((o) => api.listTeacherResources(o));

  return (
    <SafeAreaView style={s.root} edges={["top"]}>
      <TeacherHeader title={t("roster", "header")} />

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <View style={s.head}>
          <Txt variant="title">{t("roster", "header")}</Txt>
          <Txt variant="caption" color={colors.onSurfaceVariant}>
            {profile.data?.learners ?? "…"} {t("roster", "lead")}
          </Txt>
        </View>

        <View style={s.search}>
          <Icon name="search" size={19} color={colors.onSurfaceVariant} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t("roster", "searchPlaceholder")}
            placeholderTextColor={colors.onSurfaceVariant}
            style={withFont(s.searchInput)}
          />
          {query ? (
            <Pressable onPress={() => setQuery("")} hitSlop={8}>
              <Icon name="cancel" size={18} color={colors.onSurfaceVariant} />
            </Pressable>
          ) : null}
        </View>

        <Loader query={filters}>
          {(list) => (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filters}>
              {list.map((f) => (
                <Chip
                  key={f.id}
                  label={`${f.label} (${f.count})`}
                  selected={filter === f.id}
                  onPress={() => setFilter(f.id)}
                />
              ))}
            </ScrollView>
          )}
        </Loader>

        <Card style={s.invite}>
          <View style={s.inviteTop}>
            <Icon name="add-link" size={19} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <Txt variant="subheading">{t("roster", "inviteTitle")}</Txt>
              <Txt variant="caption" color={colors.onSurfaceVariant}>
                {t("roster", "inviteBody")}
              </Txt>
            </View>
          </View>
          <View style={s.linkRow}>
            <Txt
              variant="caption"
              color={colors.onSurfaceVariant}
              numberOfLines={1}
              style={{ flex: 1 }}
            >
              {inviteLink ?? "…"}
            </Txt>
            <Button
              variant="tonal"
              label={copied ? t("common", "copied") : t("common", "copy")}
              icon={copied ? "check" : "content-copy"}
              disabled={!inviteLink}
              onPress={async () => {
                if (!inviteLink) return;
                const r = await Share.share({ message: inviteLink }).catch(() => null);
                if (r?.action === Share.sharedAction) setCopied(true);
              }}
            />
          </View>
          {copied ? (
            <View style={s.copied}>
              <Icon name="check-circle" size={14} color={colors.tertiary} />
              <Txt variant="caption" color={colors.onTertiaryFixed}>
                {t("roster", "inviteCopied")}
              </Txt>
            </View>
          ) : null}
        </Card>

        <View>
          <SectionHeader title={t("roster", "listTitle")} trailing={t("roster", "sortUrgency")} />
          <Loader query={learners}>
            {(list) => (
              <View style={{ gap: spacing.md, minHeight: 120 }}>
                {list.map((l) => (
                  <Card key={l.id} style={{ gap: spacing.md }} onPress={() => router.push(`/student/${l.id}`)}>
                    <View style={s.learnerTop}>
                      <Avatar name={l.name} size={46} />
                      <View style={{ flex: 1, gap: spacing.xxs }}>
                        <View style={s.learnerNameRow}>
                          <Txt variant="subheading" numberOfLines={1}>
                            {l.flag} {l.name}
                          </Txt>
                          <Chip label={l.statusLabel} tone={statusTone[l.status]} />
                        </View>
                        <Txt variant="caption" color={colors.onSurfaceVariant}>
                          {l.course}
                        </Txt>
                      </View>
                    </View>

                    <View style={s.metaRow}>
                      <Icon name={l.whenIcon} size={15} color={colors.primary} />
                      <Txt variant="micro" style={{ flex: 1 }}>
                        {l.when}
                      </Txt>
                      <Txt variant="caption" color={colors.onSurfaceVariant}>
                        {l.progressLabel}
                      </Txt>
                    </View>

                    {l.progress !== undefined ? (
                      <View style={{ gap: spacing.xs }}>
                        <View style={s.progressLabel}>
                          <Txt variant="caption" color={colors.onSurfaceVariant}>
                            {t("roster", "phoneticProgress")}
                          </Txt>
                          <Txt variant="micro" color={colors.primary}>
                            {Math.round(l.progress * 100)}%
                          </Txt>
                        </View>
                        <ProgressBar value={l.progress} />
                      </View>
                    ) : null}

                    {l.note ? (
                      <View
                        style={[
                          s.note,
                          l.noteKind === "info" && { backgroundColor: colors.surfaceContainerHigh },
                          l.noteKind === "goal" && { backgroundColor: colors.secondaryFixed },
                        ]}
                      >
                        <Icon
                          name={
                            l.noteKind === "audio"
                              ? "mic"
                              : l.noteKind === "goal"
                                ? "celebration"
                                : l.noteKind === "info"
                                  ? "info"
                                  : "edit-note"
                          }
                          size={15}
                          color={colors.onSurfaceVariant}
                        />
                        <Txt
                          variant="caption"
                          color={colors.onSurfaceVariant}
                          style={{ flex: 1 }}
                        >
                          {l.note}
                        </Txt>
                      </View>
                    ) : null}

                    {l.attachment ? (
                      <View style={s.attachment}>
                        <View style={s.play}>
                          <Icon name="play-arrow" size={16} color={colors.onPrimary} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Txt variant="micro" numberOfLines={1}>
                            {l.attachment.label}
                          </Txt>
                          <Txt variant="caption" color={colors.onSurfaceVariant}>
                            {l.attachment.duration}
                          </Txt>
                        </View>
                        <Button
                          variant="text"
                          label={t("roster", "rate")}
                          icon="rate-review"
                          onPress={() => router.push(`/student/${l.id}`)}
                        />
                      </View>
                    ) : null}

                    <View style={s.learnerActions}>
                      <Button
                        variant="outlined"
                        label={t("roster", "folder")}
                        icon="folder-shared"
                        style={{ flex: 1 }}
                        onPress={() => router.push(`/student/${l.id}`)}
                      />
                      <Button
                        label={
                          l.status === "inactive"
                            ? t("roster", "friendlyMessage")
                            : t("roster", "chatHomework")
                        }
                        icon={l.status === "inactive" ? "mail" : "chat"}
                        style={{ flex: 1.2 }}
                        onPress={() => openChat(l.id)}
                      />
                    </View>
                  </Card>
                ))}

                {list.length === 0 ? (
                  <View style={s.empty}>
                    <Icon name="group-off" size={28} color={colors.onSurfaceVariant} />
                    <Txt variant="label" color={colors.onSurfaceVariant}>
                      {t("roster", "empty")}
                    </Txt>
                  </View>
                ) : null}
              </View>
            )}
          </Loader>
        </View>

        <View>
          <SectionHeader title={t("roster", "resourcesTitle")} trailing={t("roster", "resourcesHint")} />
          <Loader query={resources}>
            {(list) => (
              <Card style={{ padding: 0, overflow: "hidden" }}>
                {list.map((r, i) => (
                  <View key={r.id} style={[s.resource, i < list.length - 1 && s.resourceDivider]}>
                    <Icon name={r.icon} size={19} color={colors.primary} />
                    <View style={{ flex: 1 }}>
                      <Txt variant="body">{r.title}</Txt>
                      <Txt variant="caption" color={colors.onSurfaceVariant}>
                        {r.hint}
                      </Txt>
                    </View>
                    <Icon name="chevron-right" size={19} color={colors.outline} />
                  </View>
                ))}
              </Card>
            )}
          </Loader>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  scroll: { padding: layout.gutter, paddingBottom: layout.scrollEnd, gap: layout.block },
  head: { gap: spacing.xs },

  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    height: 46,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceContainer,
  },
  searchInput: { flex: 1, fontSize: 15, color: colors.onSurface, padding: 0 },
  filters: { gap: spacing.sm },

  invite: { gap: spacing.md, backgroundColor: colors.surfaceContainerLow },
  inviteTop: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md },
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surfaceContainerHigh,
    borderRadius: radius.md,
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    paddingVertical: spacing.xs,
  },
  copied: { flexDirection: "row", alignItems: "center", gap: spacing.sm },

  learnerTop: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  learnerNameRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  metaRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  progressLabel: { flexDirection: "row", justifyContent: "space-between" },
  note: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  attachment: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surfaceContainer,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  play: {
    width: 28,
    height: 28,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  learnerActions: { flexDirection: "row", gap: spacing.sm },
  empty: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xxl },

  resource: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg },
  resourceDivider: { borderBottomWidth: border.hairline, borderBottomColor: colors.outlineVariant },
});
