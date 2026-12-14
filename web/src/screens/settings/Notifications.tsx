import { useEffect, useState } from "react";
import { AppBar, Card, Loader, Switch } from "../../components/ui";
import { api, type NotificationPrefs } from "../../lib/api";
import { useQuery } from "../../lib/hooks";
import { useI18n } from "../../lib/i18n";

/** Each switch saves at once; a failed save flips it back. */
export default function Notifications() {
  const { t, locale } = useI18n();
  const query = useQuery((o) => api.getSettings(o));
  const [prefs, setPrefs] = useState<NotificationPrefs | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (query.data) setPrefs(query.data.notifications);
  }, [query.data]);

  const set = async (key: keyof NotificationPrefs, value: boolean) => {
    if (!prefs) return;
    const before = prefs;
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    setError(false);
    try {
      setPrefs((await api.updateSettings({ notifications: next }, { locale })).notifications);
    } catch {
      setPrefs(before);
      setError(true);
    }
  };

  const rows: { key: keyof NotificationPrefs; label: string; hint: string }[] = [
    { key: "messages", label: t("settings", "nMessages"), hint: t("settings", "nMessagesHint") },
    { key: "reminders", label: t("settings", "nReminders"), hint: t("settings", "nRemindersHint") },
    { key: "marketing", label: t("settings", "nMarketing"), hint: t("settings", "nMarketingHint") },
  ];

  return (
    <div className="screen screen-form">
      <AppBar title={t("settings", "notificationsTitle")} fallback="/profile" />
      <Loader query={query}>
        {() => (
          <div className="content content-tight">
            <p className="t-body muted">{t("settings", "notificationsLead")}</p>
            <Card className="list">
              {rows.map((r) => (
                <div key={r.key} className="list-row">
                  <span className="grow">
                    <span className="t-body" style={{ display: "block" }}>{r.label}</span>
                    <span className="t-caption muted">{r.hint}</span>
                  </span>
                  <Switch checked={prefs?.[r.key] ?? false} label={r.label} onChange={(v) => set(r.key, v)} />
                </div>
              ))}
            </Card>
            {error ? <p className="error-text" role="alert">{t("settings", "saveError")}</p> : null}
          </div>
        )}
      </Loader>
    </div>
  );
}
