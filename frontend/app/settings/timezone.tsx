import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { getCalendars } from "expo-localization";
import { Body, Loader } from "@/components/Screen";
import { SearchField } from "@/components/SearchField";
import { SettingsPage } from "@/components/SettingsPage";
import { Choice, Empty, ErrorNote, Txt } from "@/components/ui";
import { api, useQuery } from "@/hooks/useApi";
import { zoneLabel } from "@/lib/dates";
import { errorText } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";

/* Cameroon and the diaspora. A search looks through every zone the device
 * knows. */
const ZONES = [
  "Africa/Douala", "Africa/Lagos", "Africa/Abidjan", "Europe/Paris", "Europe/Brussels", "Europe/London",
  "Europe/Berlin", "America/Montreal", "America/Toronto", "America/New_York", "America/Chicago", "America/Los_Angeles",
];

/** Hermes on some devices has no list of its own. */
function allZones(): string[] {
  try {
    return (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf("timeZone");
  } catch {
    return [];
  }
}

function offsetLabel(zone: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "shortOffset" }).formatToParts(new Date()).find((p) => p.type === "timeZoneName")?.value ?? "";
  } catch {
    return "";
  }
}

export default function Timezone() {
  const { t, locale } = useI18n();
  const query = useQuery((o) => api.getSettings(o));
  const [current, setCurrent] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const saved = query.data?.timezone;
  useEffect(() => {
    if (saved) setCurrent(saved);
  }, [saved]);

  const device = getCalendars()[0]?.timeZone ?? null;
  const zones = useMemo(() => {
    const words = search.trim().toLowerCase();
    if (words) return [...new Set([...ZONES, ...allZones()])].filter((z) => z.toLowerCase().replace(/_/g, " ").includes(words)).slice(0, 30);
    // The device's zone first, then the saved one, then the usual ones.
    return [...new Set([device, saved, ...ZONES].filter((z): z is string => Boolean(z)))];
  }, [search, device, saved]);

  const choose = async (zone: string) => {
    const before = current;
    setCurrent(zone);
    setError(null);
    try {
      await api.updateSettings({ timezone: zone }, { locale });
    } catch (e) {
      setCurrent(before);
      setError(errorText(e, locale));
    }
  };

  return (
    <SettingsPage title={t("settings", "timezoneTitle")}>
      <Loader query={query} page>
        {() => (
          <Body tight>
            <Txt muted>{t("settings", "timezoneLead")}</Txt>
            <SearchField value={search} onChange={setSearch} placeholder={t("settings", "search")} />
            {error ? <ErrorNote>{error}</ErrorNote> : null}
            {zones.length === 0 ? <Empty icon="search-off">{t("settings", "noZone")}</Empty> : null}
            <View accessibilityRole="radiogroup">
              {zones.map((z) => (
                <Choice
                  key={z}
                  title={zoneLabel(z)}
                  meta={z === device ? t("settings", "deviceZone") : undefined}
                  selected={z === current}
                  onPress={() => choose(z)}
                  trailing={
                    <Txt variant="label" muted>
                      {offsetLabel(z)}
                    </Txt>
                  }
                />
              ))}
            </View>
          </Body>
        )}
      </Loader>
    </SettingsPage>
  );
}
