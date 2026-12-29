import type { Fluency, Language, TaughtLanguageInput } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { Icon } from "./ui";

const LEVELS: Fluency[] = ["native", "fluent", "advanced"];
/** The most languages the server keeps for one teacher. */
const MAX = 8;

/** The languages someone teaches, each with how well they speak it. */
export function TaughtLanguages({
  catalogue,
  value,
  onChange,
}: {
  catalogue: Language[];
  value: TaughtLanguageInput[];
  onChange: (next: TaughtLanguageInput[]) => void;
}) {
  const { t, fill } = useI18n();
  const name = (slug: string) => catalogue.find((l) => l.slug === slug)?.name ?? slug;
  const left = catalogue.filter((l) => !value.some((v) => v.slug === l.slug));

  return (
    <div className="stack">
      {value.map((v) => (
        <div key={v.slug} className="taught-row">
          <span className="t-subheading grow">{name(v.slug)}</span>
          <select
            className="select"
            aria-label={fill(t("teacherEdit", "levelOf"), { language: name(v.slug) })}
            value={v.level}
            onChange={(e) => onChange(value.map((x) => (x.slug === v.slug ? { ...x, level: e.target.value as Fluency } : x)))}
          >
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {t("teacherEdit", l)}
              </option>
            ))}
          </select>
          <button type="button" className="icon-btn muted" aria-label={`${t("common", "remove")} · ${name(v.slug)}`} onClick={() => onChange(value.filter((x) => x.slug !== v.slug))}>
            <Icon name="close" size={20} />
          </button>
        </div>
      ))}
      {left.length && value.length < MAX ? (
        <select
          className="select"
          aria-label={t("teacherEdit", "addLanguage")}
          value=""
          onChange={(e) => e.target.value && onChange([...value, { slug: e.target.value, level: "native" }])}
        >
          <option value="">{t("teacherEdit", "addLanguage")}</option>
          {(["heritage", "international"] as const).map((kind) => (
            <optgroup key={kind} label={t("onboarding", kind === "heritage" ? "languagesTitle" : "internationalTitle")}>
              {left
                .filter((l) => l.kind === kind)
                .map((l) => (
                  <option key={l.slug} value={l.slug}>
                    {l.name}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      ) : null}
    </div>
  );
}
