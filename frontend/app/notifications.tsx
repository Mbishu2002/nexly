import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import type { Href } from "expo-router";
import { AppBar } from "@/components/AppBar";
import { Body, Loader, Page } from "@/components/Screen";
import { Button, Empty, Icon, Row, Txt } from "@/components/ui";
import { api, useQuery } from "@/hooks/useApi";
import { dayLabel } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { lastSpace } from "@/lib/space";
import { colors, spacing } from "@/lib/theme";
import type { AppNotification } from "@/lib/api/types";

const PATHS: Record<AppNotification["target"]["kind"], (id: string) => Href> = {
  lesson: (id) => `/lesson/${id}`,
  group: (id) => `/group/${id}`,
  schedule: () => "/schedule",
  earnings: () => "/earnings",
  application: () => "/apply",
  teacher: (id) => `/teacher/${id}`,
  // Credits: the balance is on Profile. Purchases are never shown in the app.
  pass: () => "/profile",
};

/* What happened since the last visit. Opening the page marks it all read;
 * the dots stay for this visit so new entries can be told apart. */
export default function Notifications() {
  const { t, locale } = useI18n();
  const query = useQuery((o) => api.listNotifications(o));
  const fresh = query.data?.some((n) => n.unread);
  useEffect(() => {
    if (fresh) api.markNotificationsRead().catch(() => {});
  }, [fresh]);

  return (
    <Page>
      <AppBar
        title={t("notifications", "title")}
        fallback={lastSpace() === "teacher" ? "/schedule" : "/discover"}
        trailing={<Button variant="text" label={t("notifications", "settings")} to="/settings/notifications" />}
      />
      <Loader query={query} page>
        {(list) =>
          list.length === 0 ? (
            <Empty icon="notifications-none">{t("notifications", "empty")}</Empty>
          ) : (
            <Body tight>
              {byDay(list).map(([day, rows]) => (
                <View key={day}>
                  <Txt variant="label" muted>
                    {dayLabel(day, locale)}
                  </Txt>
                  {rows.map((n) => (
                    <Row
                      key={n.id}
                      to={PATHS[n.target.kind](n.target.id)}
                      lead={<Icon name={n.icon} size={24} color={colors.onSurfaceVariant} />}
                      title={
                        <View style={s.title}>
                          <Txt variant="subheading" style={{ flexShrink: 1 }}>
                            {n.title}
                          </Txt>
                          {n.unread ? <View style={s.dot} accessible accessibilityLabel={t("notifications", "unread")} /> : null}
                        </View>
                      }
                      meta={n.body}
                      trailing={
                        <Txt variant="label" muted>
                          {n.clock}
                        </Txt>
                      }
                    />
                  ))}
                </View>
              ))}
            </Body>
          )
        }
      </Loader>
    </Page>
  );
}

function byDay(list: AppNotification[]): [string, AppNotification[]][] {
  const days = new Map<string, AppNotification[]>();
  for (const n of list) days.set(n.day, [...(days.get(n.day) ?? []), n]);
  return [...days];
}

const s = StyleSheet.create({
  title: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.error },
});
