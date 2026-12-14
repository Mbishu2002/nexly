import { useEffect, useMemo, useState } from "react";
import { AppBar, Card, Icon, Loader } from "../../components/ui";
import { api } from "../../lib/api";
import { useQuery } from "../../lib/hooks";
import { useI18n } from "../../lib/i18n";

/* Cameroon and the diaspora; the browser's zone and the saved one are added. */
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
  const [error, setError] = useState(false);
  useEffect(() => {
    if (query.data) setCurrent(query.data.timezone);
  }, [query.data]);

  const device = Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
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
    <div className="screen screen-form">
      <AppBar title={t("settings", "timezoneTitle")} fallback="/profile" />
      <Loader query={query}>
        {() => (
          <div className="content content-tight">
            <p className="t-body muted">{t("settings", "timezoneLead")}</p>
            {error ? <p className="error-text" role="alert">{t("settings", "saveError")}</p> : null}
            <Card className="list">
              <div role="radiogroup" aria-label={t("settings", "timezoneTitle")}>
                {zones.map((z) => (
                  <button key={z} type="button" role="radio" aria-checked={z === current} className="list-row" onClick={() => choose(z)}>
                    <span className="grow">
                      <span className="t-body" style={{ display: "block" }}>{z.replace(/_/g, " ").replace("/", " — ")}</span>
                      <span className="t-caption muted">
                        {offsetLabel(z)}
                        {z === device ? ` · ${t("settings", "deviceZone")}` : ""}
                      </span>
                    </span>
                    {z === current ? <Icon name="check" size={20} color="var(--primary)" /> : null}
                  </button>
                ))}
              </div>
            </Card>
          </div>
        )}
      </Loader>
    </div>
  );
}
