/* Calendar labels for ISO dates ("2026-12-24"), in the app's language.
 * Shared with the website (web/ imports it as @shared/dates). */

const tag = (locale: string) => (locale === "fr" ? "fr-FR" : "en-GB");

// Noon, so the date never shifts a day across time zones.
const at = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`);

/** "Thu" and "24" for a day-picker tile. */
export function dayParts(iso: string, locale: string): { weekday: string; day: string } {
  const d = at(iso);
  if (Number.isNaN(d.getTime())) return { weekday: "", day: iso };
  return {
    weekday: d.toLocaleDateString(tag(locale), { weekday: "short" }).replace(/\.$/, ""),
    day: String(d.getDate()),
  };
}

/** "December 2026"; two months when the days span them: "Dec – Jan 2027". */
export function monthLabel(isoDates: string[], locale: string): string {
  const ds = isoDates.map(at).filter((d) => !Number.isNaN(d.getTime()));
  if (ds.length === 0) return "";
  const first = ds[0];
  const last = ds[ds.length - 1];
  const long = (d: Date) => d.toLocaleDateString(tag(locale), { month: "long", year: "numeric" });
  if (first.getMonth() === last.getMonth() && first.getFullYear() === last.getFullYear()) return long(first);
  const short = (d: Date) => d.toLocaleDateString(tag(locale), { month: "short" }).replace(/\.$/, "");
  return `${short(first)} – ${long(last)}`;
}

/** A display label like "Friday 25 Dec" → { weekday: "Fri", day: "25" },
 *  for a date badge. Null when the label has no day number ("Tomorrow"). */
export function splitDateLabel(label: string, locale = "en"): { weekday: string; day: string } | null {
  // Some endpoints send ISO dates ("2026-12-29"), others a display label.
  if (/^\d{4}-\d{2}-\d{2}/.test(label)) return dayParts(label, locale);
  const m = label.match(/^(\p{L}+)\.?\s+(\d{1,2})\b/u);
  return m ? { weekday: m[1].slice(0, 3), day: m[2] } : null;
}

/** "America/New_York" -> "New York": the city people know their zone by. */
export function zoneLabel(tz: string): string {
  return (tz.split("/").pop() ?? tz).replace(/_/g, " ");
}

/** Minutes as people say them: "25 min", "3 h", "2 days". */
export function untilLabel(minutes: number, locale: string): string {
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)} h`;
  const days = Math.round(minutes / (60 * 24));
  return `${days} ${locale === "fr" ? "jour" : "day"}${days > 1 ? "s" : ""}`;
}

/** "2026-12-30" -> "30 Dec 2026" / "30 déc. 2026", for things in the past. */
export function longDate(iso: string, locale: string): string {
  return at(iso).toLocaleDateString(tag(locale), { day: "numeric", month: "short", year: "numeric" });
}

/** The server sends ISO dates; anything else is already words. */
export function dateWords(x: string, locale: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(x) ? longDate(x, locale) : x;
}

/** "Today", "Yesterday", else "Wed 30 Dec": a heading over a day's entries. */
export function dayLabel(iso: string, locale: string): string {
  const days = Math.round((at(new Date().toLocaleDateString("sv-SE")).getTime() - at(iso).getTime()) / 86_400_000);
  if (days === 0) return locale === "fr" ? "Aujourd'hui" : "Today";
  if (days === 1) return locale === "fr" ? "Hier" : "Yesterday";
  return shortDate(iso, locale);
}

/** The ISO date `n` days later. */
export function addDays(iso: string, n: number): string {
  const d = at(iso);
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString("sv-SE");
}

/** "2026-12-26" -> "Saturday 26 December" / "Samedi 26 décembre". */
export function fullDate(iso: string, locale: string): string {
  const s = at(iso).toLocaleDateString(tag(locale), { weekday: "long", day: "numeric", month: "long" }).replace(",", "");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "2026-12-30" -> "Wed 30 Dec" / "mer. 30 déc.". */
export function shortDate(iso: string, locale: string): string {
  return at(iso).toLocaleDateString(tag(locale), { weekday: "short", day: "numeric", month: "short" });
}
