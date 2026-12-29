import { useEffect, useMemo, useState } from "react";
import { zoneLabel } from "@shared/dates";
import { errorText } from "@shared/errors";
import { SettingsPage } from "../../components/SettingsPage";
import { Empty, ErrorNote, Icon, Loader, RadioGroup } from "../../components/ui";
import { api } from "../../lib/api";
import { useQuery } from "../../lib/hooks";
import { useI18n } from "../../lib/i18n";

/* Cameroon and the diaspora. A search looks through every zone. */
const ZONES = [
  "Africa/Douala", "Africa/Lagos", "Africa/Abidjan", "Europe/Paris", "Europe/Brussels", "Europe/London",
  "Europe/Berlin", "America/Montreal", "America/Toronto", "America/New_York", "America/Chicago", "America/Los_Angeles",
];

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

  const device = Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
  const zones = useMemo(() => {
    const words = search.trim().toLowerCase();
    if (words) {
      const all = [...new Set([...ZONES, ...Intl.supportedValuesOf("timeZone")])];
      return all.filter((z) => z.toLowerCase().replace(/_/g, " ").includes(words)).slice(0, 30);
    }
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
      <Loader query={query} skeleton="rows" page>
        {() => (
          <div className="content content-tight">
            <p className="t-body muted">{t("settings", "timezoneLead")}</p>
            <label className="pill-input">
              <Icon name="search" size={20} />
              <span className="sr">{t("settings", "search")}</span>
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("settings", "search")} />
            </label>
            {error ? <ErrorNote>{error}</ErrorNote> : null}
            {zones.length === 0 ? <Empty icon="search-off">{t("settings", "noZone")}</Empty> : null}
            <RadioGroup className="options" label={t("settings", "timezoneTitle")}>
              {zones.map((z) => (
                <button key={z} type="button" role="radio" aria-checked={z === current} className={`choice${z === current ? " on" : ""}`} onClick={() => choose(z)}>
                  <span className="radio" aria-hidden="true" />
                  <span className="grow">
                    <span className="t-body block">{zoneLabel(z)}</span>
                    {z === device ? <span className="t-label muted">{t("settings", "deviceZone")}</span> : null}
                  </span>
                  <span className="t-label muted num">{offsetLabel(z)}</span>
                </button>
              ))}
            </RadioGroup>
          </div>
        )}
      </Loader>
    </SettingsPage>
  );
}
