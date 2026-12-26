import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { getCalendars } from "expo-localization";
import { AppBar } from "@/components/AppBar";
import { Loader } from "@/components/Screen";
import { Card, Icon, Txt } from "@/components/ui";
import { api, useQuery } from "@/hooks/useApi";
import { useI18n } from "@/lib/i18n";
import { colors, spacing, layout, border } from "@/lib/theme";

/* Where Nexly's learners and teachers are: Cameroon and the diaspora. The
 * device zone and the saved zone are added on top when not already listed. */
const ZONES = [
  "Africa/Douala",
  "Africa/Lagos",
  "Africa/Abidjan",
  "Europe/Paris",
  "Europe/Brussels",
  "Europe/London",
  "Europe/Berlin",
  "America/Montreal",
  "America/Toronto",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
];

function offsetLabel(zone: string): string {
  try {
    const part = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "shortOffset" })
      .formatToParts(new Date())
      .find((p) => p.type === "timeZoneName");
    return part?.value ?? "";
  } catch {
    return "";
  }
}

export default function TimezoneSettingsScreen() {
  const { t, locale } = useI18n();
  const query = useQuery((o) => api.getSettings(o));
  const [current, setCurrent] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (query.data) setCurrent(query.data.timezone);
  }, [query.data]);

  const device = getCalendars()[0]?.timeZone ?? null;
  const zones = useMemo(() => {
    const list = [...ZONES];
    if (current && !list.includes(current)) list.unshift(current);
    if (device && !list.includes(device)) list.unshift(device);
    return list;
  }, [current, device]);

  const choose = async (zone: string) => {
    const before = current;
    setCurrent(zone);
    setError(false);
    try {
      await api.updateSettings({ timezone: zone }, { locale });
    } catch {
      setCurrent(before);
      setError(true);
    }
  };

  return (
    <SafeAreaView style={s.root} edges={["top"]}>
      <AppBar title={t("settings", "timezoneTitle")} />
      <Loader query={query}>
        {() => (
          <ScrollView contentContainerStyle={s.scroll}>
            <Txt variant="body" color={colors.onSurfaceVariant}>
              {t("settings", "timezoneLead")}
            </Txt>
            {error ? (
              <Txt variant="label" color={colors.error}>
                {t("settings", "saveError")}
              </Txt>
            ) : null}
            <Card style={{ padding: 0, overflow: "hidden" }}>
              {zones.map((z, i) => (
                <Pressable
                  key={z}
                  onPress={() => choose(z)}
                  style={[s.row, i < zones.length - 1 && s.divider]}
                >
                  <View style={{ flex: 1, gap: spacing.xxs }}>
                    <Txt variant="body">{zoneName(z)}</Txt>
                    <Txt variant="caption" color={colors.onSurfaceVariant}>
                      {offsetLabel(z)}
                      {z === device ? ` · ${t("settings", "deviceZone")}` : ""}
                    </Txt>
                  </View>
                  {z === current ? <Icon name="check" size={20} color={colors.primary} /> : null}
                </Pressable>
              ))}
            </Card>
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

/** "America/New_York" → "New York (America)". */
function zoneName(zone: string): string {
  const parts = zone.replace(/_/g, " ").split("/");
  return parts.length > 1 ? `${parts[parts.length - 1]} (${parts[0]})` : parts[0];
}
