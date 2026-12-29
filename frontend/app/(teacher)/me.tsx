import { View } from "react-native";
import type { Href } from "expo-router";
import { Body, Loader, Page } from "@/components/Screen";
import TeacherHeader from "@/components/TeacherHeader";
import { Avatar, Button, Callout, Icon, Row, Section, Txt, type IconName } from "@/components/ui";
import { api, useQuery } from "@/hooks/useApi";
import { zoneLabel } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { colors, spacing } from "@/lib/theme";

export default function TeacherMe() {
  const { t } = useI18n();
  const query = useQuery((o) => api.getTeacherProfile(o));
  const settings = useQuery((o) => api.getSettings(o));

  const groups: { title: string; rows: { icon: IconName; title: string; meta?: string; to: Href }[] }[] = [
    {
      title: t("teacherProfile", "teachingTitle"),
      rows: [
        { icon: "edit", title: t("teacherEdit", "title"), meta: t("teacherEdit", "entry"), to: "/me/edit" },
        { icon: "video-library", title: t("teacherContent", "title"), meta: t("teacherContent", "entry"), to: "/teacher-content" },
        { icon: "folder-open", title: t("teacherLibrary", "title"), meta: t("teacherLibrary", "entry"), to: "/teacher-library" },
      ],
    },
    {
      title: t("profile", "settings"),
      rows: [
        { icon: "person-outline", title: t("profile", "account"), meta: settings.data?.email, to: "/settings/account" },
        { icon: "schedule", title: t("profile", "settingTimezone"), meta: settings.data ? zoneLabel(settings.data.timezone) : undefined, to: "/settings/timezone" },
        { icon: "notifications-none", title: t("profile", "settingNotifications"), to: "/settings/notifications" },
        { icon: "person-off", title: t("blocked", "title"), to: "/settings/blocked" },
        { icon: "help-outline", title: t("profile", "settingHelp"), to: "/settings/help" },
        { icon: "swap-horiz", title: t("common", "learnerSpace"), to: "/discover" },
      ],
    },
  ];

  return (
    <Page>
      <TeacherHeader title={t("teacherProfile", "header")} />
      <Loader query={query} skeleton="detail" page>
        {(me) => {
          const figures = [
            { value: `${me.hoursThisMonth} h`, label: t("teacherProfile", "thisMonth") },
            { value: me.learners, label: t("teacherProfile", "learners") },
            ...(me.reviews ? [{ value: me.rating.toFixed(1), label: `${t("teacherProfile", "avgRating")} (${me.reviews})` }] : []),
          ];
          return (
            <Body>
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.lg }}>
                <Avatar name={me.name} uri={me.avatar} size={80} />
                <View style={{ flex: 1, gap: spacing.xs }}>
                  <Txt variant="heading">{me.name}</Txt>
                  {me.badge ? <Txt muted>{me.badge}</Txt> : null}
                </View>
              </View>
              {me.listed ? null : (
                <Callout icon="visibility-off" action={<Button variant="text" label={t("teacherProfile", "fixListing")} to="/me/edit" />}>
                  {t("teacherProfile", me.hidden ? "hiddenNote" : "unlistedNote")}
                </Callout>
              )}
              <View style={{ gap: spacing.md }}>
                <View style={{ flexDirection: "row", gap: spacing.xl }}>
                  {figures.map((f) => (
                    <View key={f.label} style={{ flexShrink: 1 }}>
                      <Txt variant="title">{f.value}</Txt>
                      <Txt variant="label" muted>
                        {f.label}
                      </Txt>
                    </View>
                  ))}
                </View>
                <Button variant="text" label={t("teacherProfile", "seePublic")} to={`/teacher/${me.id}`} />
              </View>
              {groups.map((g) => (
                <Section key={g.title} title={g.title}>
                  {g.rows.map((r) => (
                    <Row key={r.title} to={r.to} lead={<Icon name={r.icon} size={24} color={colors.onSurfaceVariant} />} title={r.title} meta={r.meta} />
                  ))}
                </Section>
              ))}
            </Body>
          );
        }}
      </Loader>
    </Page>
  );
}
