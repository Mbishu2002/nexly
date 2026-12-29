import { useEffect } from "react";
import { dayLabel } from "@shared/dates";
import { AppBar, Button, Empty, Icon, Loader, Row } from "../components/ui";
import { api, type AppNotification } from "../lib/api";
import { lastSpace } from "../lib/home";
import { useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";

const PATHS: Record<AppNotification["target"]["kind"], (id: string) => string> = {
  lesson: (id) => `/lesson/${id}`,
  group: (id) => `/groups/${id}`,
  schedule: () => "/schedule",
  earnings: () => "/earnings",
  application: () => "/apply",
  teacher: (id) => `/teacher/${id}`,
  pass: () => "/pass/history",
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
    <div className="screen screen-narrow">
      <AppBar
        title={t("notifications", "title")}
        fallback={lastSpace() === "teacher" ? "/schedule" : "/discover"}
        trailing={<Button variant="link" label={t("notifications", "settings")} to="/settings/notifications" />}
      />
      <Loader query={query} page>
        {(list) =>
          list.length === 0 ? (
            <Empty icon="notifications-none">{t("notifications", "empty")}</Empty>
          ) : (
            <div className="content content-tight">
              {byDay(list).map(([day, rows]) => (
                <section key={day}>
                  <h2 className="t-label muted">{dayLabel(day, locale)}</h2>
                  {rows.map((n) => (
                    <Row
                      key={n.id}
                      to={PATHS[n.target.kind](n.target.id)}
                      lead={<Icon name={n.icon} size={24} color="var(--on-surface-variant)" />}
                      title={
                        <span className="row">
                          {n.title}
                          {n.unread ? <span className="new-dot" role="img" aria-label={t("notifications", "unread")} /> : null}
                        </span>
                      }
                      meta={n.body}
                      trailing={<span className="t-label muted num">{n.clock}</span>}
                    />
                  ))}
                </section>
              ))}
            </div>
          )
        }
      </Loader>
    </div>
  );
}

function byDay(list: AppNotification[]): [string, AppNotification[]][] {
  const days = new Map<string, AppNotification[]>();
  for (const n of list) days.set(n.day, [...(days.get(n.day) ?? []), n]);
  return [...days];
}
