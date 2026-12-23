import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useCallback, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Avatar, Button, Card, Chip, Icon, SectionHeader, Txt, type IconName } from "@/components/ui";
import { Loader, LocaleToggle } from "@/components/Screen";
import { api, useQuery } from "@/hooks/useApi";
import { useI18n } from "@/lib/i18n";
import { colors, radius, spacing, layout, border } from "@/lib/theme";

export default function Profile() {
  const router = useRouter();
  const { t, isDeviceDefault } = useI18n();
  const [focusTick, setFocusTick] = useState(0);
  useFocusEffect(useCallback(() => setFocusTick((n) => n + 1), []));
  const query = useQuery((o) => api.getStudent(o));
  // Refetched on focus so the hints reflect changes made in the sub-screens.
  const settingsQuery = useQuery((o) => api.getSettings(o), [focusTick]);
  const prefs = settingsQuery.data?.notifications;

  return (
    <SafeAreaView style={s.root} edges={["top"]}>
      <View style={s.appbar}>
        <Txt variant="title">{t("profile", "title")}</Txt>
        <Pressable
          hitSlop={8}
          onPress={() => router.push("/settings/account")}
          accessibilityLabel={t("profile", "account")}
        >
          <Icon name="settings" size={22} color={colors.onSurfaceVariant} />
        </Pressable>
      </View>

      <Loader query={query}>
        {(student) => {
          const settings: {
            icon: IconName;
            label: string;
            hint?: string;
            onPress?: () => void;
          }[] = [
            {
              icon: "translate",
              label: t("profile", "settingLanguages"),
              hint: student.languages.join(", "),
              // Re-runs onboarding to add another language.
              onPress: () => router.push("/?edit=1"),
            },
            {
              icon: "notifications",
              label: t("profile", "settingNotifications"),
              hint: prefs
                ? [
                    prefs.messages && t("settings", "nMessages"),
                    prefs.reminders && t("settings", "nReminders"),
                    prefs.marketing && t("settings", "nMarketing"),
                  ]
                    .filter(Boolean)
                    .join(", ") || undefined
                : undefined,
              onPress: () => router.push("/settings/notifications"),
            },
            {
              icon: "schedule",
              label: t("profile", "settingTimezone"),
              hint: settingsQuery.data?.timezone.replace(/_/g, " "),
              onPress: () => router.push("/settings/timezone"),
            },
            {
              icon: "shield",
              label: t("profile", "settingSafety"),
              // Reports are filed from a lesson; this explains how.
              onPress: () => router.push("/settings/help?topic=safety"),
            },
            {
              icon: "help-outline",
              label: t("profile", "settingHelp"),
              onPress: () => router.push("/settings/help"),
            },
            {
              icon: "person-outline",
              label: t("profile", "account"),
              hint: settingsQuery.data?.email,
              onPress: () => router.push("/settings/account"),
            },
          ];

          return (
            <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
              <Card style={s.header}>
                <Avatar name={student.name} size={64} />
                <View style={{ flex: 1, gap: spacing.xs }}>
                  <Txt variant="title">{student.name}</Txt>
                  <View style={s.headerChips}>
                    <Chip label={`${t("profile", "level")} ${student.level}`} tone="primary" />
                    <Chip
                      label={`${student.passCredits} ${t("profile", "credits")}`}
                      tone="secondary"
                      icon="bolt"
                    />
                  </View>
                </View>
              </Card>

              <View style={s.stats}>
                {[
                  {
                    icon: "local-fire-department" as IconName,
                    value: `${student.streak}`,
                    label: t("profile", "streakDays"),
                  },
                  {
                    icon: "timer" as IconName,
                    value: `${student.minutesLearned}`,
                    label: t("profile", "minutesLearned"),
                  },
                  {
                    icon: "school" as IconName,
                    value: `${student.lessonsTaken}`,
                    label: t("profile", "lessonsTaken"),
                  },
                ].map((st) => (
                  <View key={st.label} style={s.stat}>
                    <Icon name={st.icon} size={20} color={colors.primary} />
                    <Txt variant="title">{st.value}</Txt>
                    <Txt
                      variant="caption"
                      color={colors.onSurfaceVariant}
                      style={{ textAlign: "center" }}
                    >
                      {st.label}
                    </Txt>
                  </View>
                ))}
              </View>

              <Card style={s.localeCard}>
                <Icon name="language" size={20} color={colors.primary} />
                <View style={{ flex: 1 }}>
                  <Txt variant="body">{t("profile", "appLanguage")}</Txt>
                  <Txt variant="caption" color={colors.onSurfaceVariant}>
                    {isDeviceDefault
                      ? t("profile", "appLanguageDevice")
                      : t("profile", "appLanguageChosen")}
                  </Txt>
                </View>
                <LocaleToggle />
              </Card>

              {/* Per _ARCHITECTURE_PLAN.md §6 the mobile app never shows prices,
                  checkout or a purchase link: billing lives on the website. */}
              <Card style={s.billing}>
                <View style={s.billingRow}>
                  <Icon name="account-balance-wallet" size={20} color={colors.tertiary} />
                  <Txt variant="subheading">{t("profile", "billingTitle")}</Txt>
                </View>
                <Txt variant="caption" color={colors.onSurfaceVariant}>
                  {t("profile", "billingBody")}
                </Txt>
              </Card>

              <View>
                <SectionHeader title={t("profile", "settings")} />
                <Card style={{ padding: 0, overflow: "hidden" }}>
                  {settings.map((item, i) => (
                    <Pressable
                      key={item.label}
                      onPress={item.onPress}
                      style={[s.settingRow, i < settings.length - 1 && s.settingDivider]}
                    >
                      <Icon name={item.icon} size={20} color={colors.onSurfaceVariant} />
                      <View style={{ flex: 1 }}>
                        <Txt variant="body">{item.label}</Txt>
                        {item.hint ? (
                          <Txt
                            variant="caption"
                            color={colors.onSurfaceVariant}
                          >
                            {item.hint}
                          </Txt>
                        ) : null}
                      </View>
                      <Icon name="chevron-right" size={20} color={colors.outline} />
                    </Pressable>
                  ))}
                </Card>
              </View>

              <Button
                variant="text"
                full
                label={t("profile", "becomeTeacher")}
                icon="school"
                onPress={() => router.push("/apply")}
              />
            </ScrollView>
          );
        }}
      </Loader>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  appbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: layout.gutter,
    height: layout.appBarHeight,
  },
  scroll: { padding: layout.gutter, paddingBottom: layout.scrollEnd, gap: layout.section },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.lg },
  headerChips: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" },
  stats: { flexDirection: "row", gap: spacing.md },
  stat: {
    flex: 1,
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: radius.lg,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.sm,
  },
  localeCard: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  billing: { gap: spacing.md },
  billingRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  settingRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg },
  settingDivider: { borderBottomWidth: border.hairline, borderBottomColor: colors.outlineVariant },
});
