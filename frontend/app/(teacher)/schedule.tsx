import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Avatar, Button, Card, Chip, Icon, SectionHeader, Txt } from "@/components/ui";
import { Loader } from "@/components/Screen";
import TeacherHeader from "@/components/TeacherHeader";
import { api, useQuery } from "@/hooks/useApi";
import { untilLabel } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { colors, radius, spacing, border, layout } from "@/lib/theme";
import type { IconName } from "@/components/ui";
import type { Slot, SlotState } from "@/lib/api/types";

const stateStyle: Record<SlotState, { bg: string; border: string; icon: IconName; tint: string }> = {
  done: { bg: colors.surfaceContainerLow, border: colors.outlineVariant, icon: "check-circle", tint: colors.tertiary },
  next: { bg: colors.primaryFixed, border: colors.primary, icon: "sensors", tint: colors.primary },
  booked: { bg: colors.surfaceContainerLowest, border: colors.outlineVariant, icon: "event-available", tint: colors.primary },
  open: { bg: colors.surfaceContainerLowest, border: colors.secondaryContainer, icon: "lock-open", tint: colors.secondary },
  blocked: { bg: colors.surfaceContainer, border: colors.outlineVariant, icon: "bedtime", tint: colors.onSurfaceVariant },
  pending: { bg: colors.secondaryFixed, border: colors.secondary, icon: "hourglass-top", tint: colors.secondary },
};

export default function TeacherSchedule() {
  const router = useRouter();
  const { t, locale, fill } = useI18n();

  // Empty until a day is tapped: the backend then defaults to today.
  const [day, setDay] = useState("");
  const [editing, setEditing] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [slotOverride, setSlotOverride] = useState<Slot[] | null>(null);
  const [slotError, setSlotError] = useState<string | null>(null);
  const [autoAccept, setAutoAccept] = useState<boolean | null>(null);
  const [autoAcceptError, setAutoAcceptError] = useState(false);

  const profile = useQuery((o) => api.getTeacherProfile(o));
  const next = useQuery((o) => api.getNextSession(o));
  const week = useQuery((o) => api.getWeek(o));
  const slots = useQuery((o) => api.listSlots(day, o), [day]);
  useEffect(() => setSlotOverride(null), [slots.data]);
  useEffect(() => {
    if (profile.data) setAutoAccept(profile.data.autoAccept);
  }, [profile.data]);

  const toggleAutoAccept = async () => {
    if (autoAccept === null) return;
    const next = !autoAccept;
    setAutoAccept(next);
    setAutoAcceptError(false);
    try {
      await api.updateTeacherSettings({ autoAccept: next });
    } catch {
      setAutoAccept(!next);
      setAutoAcceptError(true);
    }
  };
  const today = week.data?.find((d) => d.today)?.date ?? "";
  const selectedDay = day || today;

  const runSlots = async (call: () => Promise<Slot[]>) => {
    setSlotError(null);
    try {
      setSlotOverride(await call());
      return true;
    } catch (e) {
      setSlotError(e instanceof Error ? e.message : String(e));
      return false;
    }
  };

  const saveSlots = async () => {
    if (!selectedDay || picked.length === 0) return;
    const ok = await runSlots(() => api.addSlots({ day: selectedDay, times: picked }, { locale }));
    if (ok) {
      setPicked([]);
      setEditing(false);
    }
  };

  return (
    <SafeAreaView style={s.root} edges={["top"]}>
      <TeacherHeader />

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <Loader query={profile}>
          {(me) => (
            <>
              <View style={s.greeting}>
                <Txt variant="title">
                  {t("teacherSchedule", "greeting")}, Dr. {me.firstName} 👋
                </Txt>
                <Txt variant="caption" color={colors.onSurfaceVariant}>
                  {t("teacherSchedule", "greetingLead")}
                </Txt>
                <View style={s.greetChips}>
                  <Chip label={me.badge} tone="tertiary" icon="verified" />
                  <Chip label={me.status} tone="secondary" />
                </View>
              </View>

              <View style={s.kpis}>
                {[
                  {
                    label: t("teacherSchedule", "today"),
                    icon: "event-available" as IconName,
                    value: `${me.sessionsToday} ${t("teacherSchedule", "sessions")}`,
                    hint: `${me.sessionsDone} ${t("teacherSchedule", "doneUpcoming")} • ${me.sessionsUpcoming} ${t("teacherSchedule", "upcoming")}`,
                  },
                  {
                    label: t("teacherSchedule", "volume"),
                    icon: "hourglass-top" as IconName,
                    value: `${me.hoursThisMonth}h`,
                    hint: t("teacherSchedule", "volumeHint"),
                  },
                  {
                    label: t("teacherSchedule", "quality"),
                    icon: "star" as IconName,
                    value: `${me.rating}`,
                    hint: `${me.reviews} ${t("teacherSchedule", "qualityHint")}`,
                  },
                ].map((k) => (
                  <View key={k.label} style={s.kpi}>
                    <Txt variant="micro" color={colors.onSurfaceVariant}>
                      {k.label}
                    </Txt>
                    <View style={s.kpiValue}>
                      <Icon name={k.icon} size={16} color={colors.primary} />
                      <Txt variant="heading">{k.value}</Txt>
                    </View>
                    <Txt variant="caption" color={colors.onSurfaceVariant}>
                      {k.hint}
                    </Txt>
                  </View>
                ))}
              </View>
            </>
          )}
        </Loader>

        <Loader query={next}>
          {(n) => n === null ? (
            <Txt variant="label" color={colors.onSurfaceVariant}>{t("teacherSchedule", "noNext")}</Txt>
          ) : (
            <Card style={s.next}>
              <View style={s.nextTop}>
                <Chip
                  label={n.inMinutes === 0 ? `${t("teacherSchedule", "now")} · ${n.at}` : `${t("teacherSchedule", "inMinutes")} ${untilLabel(n.inMinutes, locale)} · ${n.at}`}
                  tone="secondary"
                  icon="timer"
                />
              </View>
              <View style={s.nextStudent}>
                <Avatar name={n.student || n.topic} size={46} />
                <View style={{ flex: 1, gap: spacing.xxs }}>
                  <View style={s.nextNameRow}>
                    <Txt variant="subheading">{n.student || n.topic}</Txt>
                    {n.level ? <Chip label={n.level} tone="primary" /> : null}
                  </View>
                  <Txt variant="caption" color={colors.onSurfaceVariant}>
                    {n.topic}
                  </Txt>
                </View>
              </View>
              <View style={s.nextProgress}>
                <Icon name="history-edu" size={15} color={colors.onSurfaceVariant} />
                <Txt variant="caption" color={colors.onSurfaceVariant}>
                  {n.progress}
                </Txt>
              </View>
              <Button
                full
                label={t("teacherSchedule", "openRoom")}
                icon="videocam"
                disabled={!n.joinable}
                onPress={() => router.push(`/classroom/${n.id}`)}
              />
              {n.kind === "single" ? <View style={s.nextActions}>
                <Button
                  variant="outlined"
                  label={t("teacherSchedule", "fileNotes")}
                  icon="folder-shared"
                  style={{ flex: 1 }}
                  onPress={() => router.push(`/student/${n.studentId}`)}
                />
                <Button
                  variant="outlined"
                  label={t("teacherSchedule", "quickMessage")}
                  icon="chat"
                  style={{ flex: 1 }}
                  onPress={async () => {
                    // The thread id lives on the learner record; fall back to
                    // their page if there is no conversation yet.
                    const detail = await api
                      .getLearner(n.studentId, { locale })
                      .catch(() => null);
                    router.push(
                      detail?.threadId ? `/chat/${detail.threadId}` : `/student/${n.studentId}`,
                    );
                  }}
                />
              </View> : null}
            </Card>
          )}
        </Loader>

        <View>
          <SectionHeader
            title={t("teacherSchedule", "planningTitle")}
            trailing={t("teacherSchedule", "planningHint")}
          />
          <Loader query={week}>
            {(days) => (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.days}>
                {days.map((d) => {
                  const on = selectedDay === d.date;
                  return (
                    <Pressable key={d.date} onPress={() => setDay(d.date)} style={[s.day, on && s.dayOn]}>
                      <Txt variant="micro" color={on ? colors.onPrimary : colors.onSurfaceVariant}>
                        {d.today ? t("teacherSchedule", "today") : d.day}
                      </Txt>
                      <Txt variant="heading" color={on ? colors.onPrimary : colors.onSurface}>
                        {Number(d.date.slice(8, 10))}
                      </Txt>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
          </Loader>

          <Loader query={slots}>
            {(fetched) => {
              const list = slotOverride ?? fetched;
              return (
              <View style={{ gap: spacing.md, marginTop: spacing.lg, minHeight: 80 }}>
                {slotError ? (
                  <Txt variant="label" color={colors.error}>
                    {slotError}
                  </Txt>
                ) : null}
                {list.map((sl) => {
                  const st = stateStyle[sl.state];
                  return (
                    <View
                      key={sl.id}
                      style={[
                        s.slot,
                        { backgroundColor: st.bg, borderColor: st.border },
                        sl.state === "next" && { borderWidth: border.strong },
                      ]}
                    >
                      <View style={s.slotTime}>
                        <Txt variant="subheading">{sl.start}</Txt>
                        <Txt variant="caption" color={colors.onSurfaceVariant}>
                          {sl.end}
                        </Txt>
                      </View>

                      <View style={s.slotBody}>
                        <View style={s.slotHeadRow}>
                          <Icon name={st.icon} size={16} color={st.tint} />
                          <Txt variant="subheading" numberOfLines={1} style={{ flex: 1 }}>
                            {sl.student ?? sl.title}
                          </Txt>
                          <Chip
                            label={sl.statusLabel}
                            tone={sl.state === "next" ? "primary" : "neutral"}
                          />
                        </View>

                        {sl.student ? (
                          <Txt variant="caption" color={colors.onSurfaceVariant}>
                            {sl.studentMeta ? `${sl.studentMeta} · ` : ""}
                            {sl.title}
                          </Txt>
                        ) : null}

                        {sl.note ? (
                          <View style={s.slotNote}>
                            {sl.noteIcon ? (
                              <Icon name={sl.noteIcon} size={14} color={colors.onSurfaceVariant} />
                            ) : null}
                            <Txt
                              variant="caption"
                              color={colors.onSurfaceVariant}
                              style={{ flex: 1 }}
                            >
                              {sl.note}
                            </Txt>
                          </View>
                        ) : null}

                        {sl.state === "open" && !sl.student ? (
                          <Button
                            variant="text"
                            label={t("teacherSchedule", "blockSlot")}
                            icon="block"
                            onPress={() => runSlots(() => api.blockSlot(sl.id, { locale }))}
                          />
                        ) : sl.state === "pending" && sl.lessonId ? (
                          <View style={s.requestActions}>
                            <Button
                              variant="outlined"
                              label={t("teacherSchedule", "decline")}
                              icon="close"
                              style={{ flex: 1 }}
                              onPress={() => runSlots(() => api.declineLesson(sl.lessonId!, { locale }))}
                            />
                            <Button
                              label={t("teacherSchedule", "accept")}
                              icon="check"
                              style={{ flex: 1 }}
                              onPress={() => runSlots(() => api.acceptLesson(sl.lessonId!, { locale }))}
                            />
                          </View>
                        ) : sl.state === "blocked" ? (
                          <Button
                            variant="text"
                            label={t("teacherSchedule", "unblockSlot")}
                            icon="lock-open"
                            onPress={() => runSlots(() => api.unblockSlot(sl.id, { locale }))}
                          />
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </View>
              );
            }}
          </Loader>
        </View>

        <View>
          <SectionHeader
            title={t("teacherSchedule", "slotsTitle")}
            trailing={t("teacherSchedule", "slotsHint")}
          />
          <Card style={{ gap: spacing.lg }}>
            <Button
              variant="tonal"
              full
              label={t("teacherSchedule", "addSlots")}
              icon={editing ? "expand-less" : "add"}
              onPress={() => setEditing((v) => !v)}
            />
            {editing ? (
              <View style={{ gap: spacing.md }}>
                <Txt variant="label" color={colors.onSurfaceVariant}>
                  {fill(t("teacherSchedule", "pickTimes"), { day: selectedDay })}
                </Txt>
                <View style={s.timeGrid}>
                  {SLOT_TIMES.map((tm) => (
                    <Chip
                      key={tm}
                      label={tm}
                      selected={picked.includes(tm)}
                      onPress={() =>
                        setPicked((p) => (p.includes(tm) ? p.filter((x) => x !== tm) : [...p, tm]))
                      }
                    />
                  ))}
                </View>
                <Button
                  full
                  label={t("teacherSchedule", "saveSlots")}
                  icon="check"
                  disabled={picked.length === 0}
                  onPress={saveSlots}
                />
              </View>
            ) : null}

            <Pressable style={s.toggleRow} onPress={toggleAutoAccept} disabled={autoAccept === null}>
              <Icon name="auto-mode" size={20} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Txt variant="body">{t("teacherSchedule", "autoAccept")}</Txt>
                <Txt variant="caption" color={colors.onSurfaceVariant}>
                  {t("teacherSchedule", "autoAcceptHint")}
                </Txt>
              </View>
              <View style={[s.switch, autoAccept && s.switchOn]}>
                <View style={[s.knob, autoAccept && s.knobOn]} />
              </View>
            </Pressable>
            {autoAcceptError ? (
              <Txt variant="label" color={colors.error}>
                {t("settings", "saveError")}
              </Txt>
            ) : null}

            <View style={s.divider} />

            <Pressable
              style={s.toggleRow}
              onPress={() => router.push("/teacher-library")}
              accessibilityRole="button"
            >
              <Icon name="menu-book" size={20} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Txt variant="body">{t("teacherSchedule", "docsTitle")}</Txt>
                <Txt variant="caption" color={colors.onSurfaceVariant}>
                  {t("teacherSchedule", "docsHint")}
                </Txt>
              </View>
              <Icon name="arrow-forward" size={18} color={colors.outline} />
            </Pressable>
          </Card>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/** Hourly starts offered in the slot editor (50-minute lessons). */
const SLOT_TIMES = Array.from({ length: 15 }, (_, i) => `${String(7 + i).padStart(2, "0")}:00`);

const s = StyleSheet.create({
  timeGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  requestActions: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm },
  root: { flex: 1, backgroundColor: colors.surface },
  scroll: { padding: layout.gutter, paddingBottom: layout.scrollEnd, gap: layout.section },

  greeting: { gap: spacing.sm },
  greetChips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.xs },

  kpis: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.xl },
  kpi: {
    flex: 1,
    gap: spacing.xs,
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  kpiValue: { flexDirection: "row", alignItems: "center", gap: spacing.xs },

  next: { gap: spacing.md, borderColor: colors.primary, borderWidth: border.strong },
  nextTop: { flexDirection: "row", alignItems: "center" },
  nextStudent: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  nextNameRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  nextProgress: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  nextActions: { flexDirection: "row", gap: spacing.sm },

  days: { gap: spacing.sm, paddingBottom: spacing.xs },
  day: {
    width: 54,
    alignItems: "center",
    gap: spacing.xxs,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: border.hairline,
    borderColor: colors.outlineVariant,
  },
  dayOn: { backgroundColor: colors.primary, borderColor: colors.primary },

  slot: { flexDirection: "row", gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, borderWidth: border.hairline },
  slotTime: { width: 48, alignItems: "flex-start", gap: spacing.xxs },
  slotBody: { flex: 1, gap: spacing.xs },
  slotHeadRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  slotNote: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },

  toggleRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  switch: {
    width: 42,
    height: 24,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainerHighest,
    padding: spacing.xs,
    justifyContent: "center",
  },
  switchOn: { backgroundColor: colors.primary },
  knob: { width: 18, height: 18, borderRadius: radius.pill, backgroundColor: colors.outline },
  knobOn: { backgroundColor: colors.onPrimary, alignSelf: "flex-end" },
  divider: { height: 1, backgroundColor: colors.outlineVariant },
});
