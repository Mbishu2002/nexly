import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Switch, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppBar } from "@/components/AppBar";
import { Loader } from "@/components/Screen";
import { Card, Txt } from "@/components/ui";
import { api, useQuery } from "@/hooks/useApi";
import type { NotificationPrefs } from "@/lib/api/types";
import { useI18n } from "@/lib/i18n";
import { colors, spacing, layout, border } from "@/lib/theme";

/** Each switch saves immediately; a failed save flips it back. */
export default function NotificationSettingsScreen() {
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
      const saved = await api.updateSettings({ notifications: next }, { locale });
      setPrefs(saved.notifications);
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
    <SafeAreaView style={s.root} edges={["top"]}>
      <AppBar title={t("settings", "notificationsTitle")} />
      <Loader query={query}>
        {() => (
          <ScrollView contentContainerStyle={s.scroll}>
            <Txt variant="body" color={colors.onSurfaceVariant}>
              {t("settings", "notificationsLead")}
            </Txt>
            <Card style={{ padding: 0, overflow: "hidden" }}>
              {rows.map((r, i) => (
                <View key={r.key} style={[s.row, i < rows.length - 1 && s.divider]}>
                  <View style={{ flex: 1, gap: spacing.xxs }}>
                    <Txt variant="body">{r.label}</Txt>
                    <Txt variant="caption" color={colors.onSurfaceVariant}>
                      {r.hint}
                    </Txt>
                  </View>
                  <Switch
                    value={prefs?.[r.key] ?? false}
                    onValueChange={(v) => set(r.key, v)}
                    trackColor={{ true: colors.primary, false: colors.surfaceContainerHighest }}
                  />
                </View>
              ))}
            </Card>
            {error ? (
              <Txt variant="label" color={colors.error}>
                {t("settings", "saveError")}
              </Txt>
            ) : null}
          </ScrollView>
        )}
      </Loader>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  scroll: { padding: layout.gutter, paddingBottom: layout.scrollEnd, gap: layout.block },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg },
  divider: { borderBottomWidth: border.hairline, borderBottomColor: colors.outlineVariant },
});
