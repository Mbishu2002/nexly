import { useEffect, useState } from "react";
import { errorText } from "@shared/errors";
import { SettingsPage } from "../../components/SettingsPage";
import { ErrorNote, Loader, Row, Switch } from "../../components/ui";
import { api, type NotificationPrefs } from "../../lib/api";
import { useQuery } from "../../lib/hooks";
import { useI18n } from "../../lib/i18n";

/** Each switch saves at once; a failed save flips it back. */
export default function Notifications() {
  const { t, locale } = useI18n();
  const query = useQuery((o) => api.getSettings(o));
  const [prefs, setPrefs] = useState<NotificationPrefs | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (query.data) setPrefs(query.data.notifications);
  }, [query.data]);

  const set = async (key: keyof NotificationPrefs, value: boolean) => {
    if (!prefs) return;
    const before = prefs;
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    setError(null);
    try {
      setPrefs((await api.updateSettings({ notifications: next }, { locale })).notifications);
    } catch (e) {
      setPrefs(before);
      setError(errorText(e, locale));
    }
  };

  const rows: { key: keyof NotificationPrefs; label: string; hint: string }[] = [
    { key: "messages", label: t("settings", "nMessages"), hint: t("settings", "nMessagesHint") },
    { key: "reminders", label: t("settings", "nReminders"), hint: t("settings", "nRemindersHint") },
    { key: "marketing", label: t("settings", "nMarketing"), hint: t("settings", "nMarketingHint") },
  ];

  return (
    <SettingsPage title={t("settings", "notificationsTitle")}>
      <Loader query={query} skeleton="rows" page>
        {() => (
          <div className="content content-tight">
            <p className="t-body muted">{t("settings", "notificationsLead")}</p>
            <div>
              {rows.map((r) => (
                <Row
                  key={r.key}
                  title={r.label}
                  meta={r.hint}
                  trailing={<Switch checked={prefs?.[r.key] ?? false} label={r.label} onChange={(v) => set(r.key, v)} />}
                />
              ))}
            </div>
            {error ? <ErrorNote>{error}</ErrorNote> : null}
          </div>
        )}
      </Loader>
    </SettingsPage>
  );
}
