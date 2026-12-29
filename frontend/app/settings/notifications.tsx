import { useEffect, useState } from "react";
import { View } from "react-native";
import { Body, Loader } from "@/components/Screen";
import { SettingsPage } from "@/components/SettingsPage";
import { ErrorNote, SwitchRow, Txt } from "@/components/ui";
import { api, useQuery } from "@/hooks/useApi";
import { errorText } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import type { NotificationPrefs } from "@/lib/api/types";

/** Each switch saves at once; a failed save flips it back. */
export default function NotificationSettings() {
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
      <Loader query={query} page>
        {() => (
          <Body tight>
            <Txt muted>{t("settings", "notificationsLead")}</Txt>
            <View>
              {rows.map((r) => (
                <SwitchRow key={r.key} title={r.label} hint={r.hint} checked={prefs?.[r.key] ?? false} onChange={(v) => set(r.key, v)} />
              ))}
            </View>
            {error ? <ErrorNote>{error}</ErrorNote> : null}
          </Body>
        )}
      </Loader>
    </SettingsPage>
  );
}
