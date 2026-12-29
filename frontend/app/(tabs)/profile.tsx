import { View } from "react-native";
import type { Href } from "expo-router";
import { Bell, Body, Loader, LocaleToggle, Page, TabHeader } from "@/components/Screen";
import { Avatar, Icon, Row, Section, Txt, type IconName } from "@/components/ui";
import { api, useQuery } from "@/hooks/useApi";
import { zoneLabel } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { colors, spacing } from "@/lib/theme";

export default function Profile() {
  const { t } = useI18n();
  const query = useQuery((o) => api.getStudent(o));
  const settings = useQuery((o) => api.getSettings(o));
  const lead = (name: IconName, color: string = colors.onSurfaceVariant) => <Icon name={name} size={24} color={color} />;

  const rows: { icon: IconName; title: string; meta?: string; to: Href }[] = [
    { icon: "person-outline", title: t("profile", "account"), meta: settings.data?.email, to: "/settings/account" },
    { icon: "translate", title: t("profile", "addLanguage"), to: "/?edit=1" },
    { icon: "favorite-border", title: t("profile", "savedTeachers"), to: "/discover?filter=saved" },
    { icon: "schedule", title: t("profile", "settingTimezone"), meta: settings.data ? zoneLabel(settings.data.timezone) : undefined, to: "/settings/timezone" },
    { icon: "notifications-none", title: t("profile", "settingNotifications"), to: "/settings/notifications" },
    { icon: "person-off", title: t("blocked", "title"), to: "/settings/blocked" },
    { icon: "help-outline", title: t("profile", "settingHelp"), to: "/settings/help" },
  ];

  return (
    <Page>
      <TabHeader title={t("profile", "title")}>
        <Bell />
      </TabHeader>
      <Loader query={query} skeleton="detail" page>
        {(me) => (
          <Body>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.lg }}>
              <Avatar name={me.name} uri={me.avatar} size={80} />
              <View style={{ flex: 1, gap: spacing.xs }}>
                <Txt variant="heading">{me.name}</Txt>
                <Txt muted>{[me.languages.join(", "), `${t("profile", "level")} ${me.level}`].filter(Boolean).join(" · ")}</Txt>
              </View>
            </View>

            <View style={{ flexDirection: "row", gap: spacing.xl }}>
              {[
                [me.lessonsTaken, t("profile", "lessonsTaken")],
                [me.minutesLearned, t("profile", "minutesLearned")],
                [me.streak, t("profile", "streakDays")],
              ].map(([value, label]) => (
                <View key={label} style={{ flexShrink: 1 }}>
                  <Txt variant="title">{value}</Txt>
                  <Txt variant="label" muted>
                    {label}
                  </Txt>
                </View>
              ))}
            </View>

            {/* The balance only. The app never sells credits nor says where
                they are sold (_ARCHITECTURE_PLAN.md section 6). */}
            <View>
              <Txt variant="label" muted>
                {t("profile", "credits")}
              </Txt>
              <Txt variant="display">{me.passCredits}</Txt>
              <Txt variant="label" muted>
                {t("profile", "billingBody")}
              </Txt>
            </View>

            <Section title={t("profile", "settings")}>
              {rows.map((r) => (
                <Row key={r.title} to={r.to} lead={lead(r.icon)} title={r.title} meta={r.meta} />
              ))}
              <Row lead={lead("language")} title={t("common", "language")} trailing={<LocaleToggle />} />
              <Row
                to={me.isTeacher ? "/schedule" : "/apply"}
                lead={lead("school", colors.primary)}
                title={t("profile", me.isTeacher ? "teacherSpace" : "teachTitle")}
                meta={t("profile", me.isTeacher ? "teacherSpaceHint" : "teachHint")}
              />
            </Section>
          </Body>
        )}
      </Loader>
    </Page>
  );
}
