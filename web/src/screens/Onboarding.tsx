import { useState } from "react";
import { Button, Chip, ErrorNote, Icon, Loader, LocaleToggle, SectionHeader } from "../components/ui";
import { api } from "../lib/api";
import { useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { back, canGoBack, navigate } from "../lib/router";
import type { ScreenProps } from "../lib/screen";
import { markOnboarded } from "../lib/session";

/* First-run language choice, and "add a language" from Profile (?edit=1).
 * Cameroonian languages first, then the international ones. */
const LANGUAGE_GROUPS = [
  { kind: "heritage", title: "languagesTitle" },
  { kind: "international", title: "internationalTitle" },
] as const;

export default function Onboarding({ query: params }: ScreenProps) {
  const editing = params.get("edit") === "1";
  const { t } = useI18n();
  const query = useQuery((o) => api.getOnboarding(o));
  const [lang, setLang] = useState<string | null>(null);
  const [goals, setGoals] = useState<string[]>([]);
  const [level, setLevel] = useState("A0");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const finish = () => {
    markOnboarded();
    if (editing && canGoBack()) back();
    else navigate("/discover", { replace: true });
  };

  const submit = async () => {
    if (!lang) return;
    setSaving(true);
    setSaveError(null);
    try {
      await api.saveOnboarding({ language: lang, goals, level });
      finish();
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const toggleGoal = (id: string) => setGoals((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  return (
    <div className="screen screen-narrow">
      <header className="appbar onboarding-head">
        <div className="row">
          {canGoBack() ? (
            <button type="button" className="icon-btn" onClick={() => back()} aria-label={t("common", "back")}>
              <Icon name="arrow-back" />
            </button>
          ) : null}
          <h1 className="t-heading grow">{t("onboarding", "title")}</h1>
          <LocaleToggle />
          <button type="button" className="linkish t-subheading" onClick={finish}>
            {t("common", "skip")}
          </button>
        </div>
        <div className="row t-label muted between">
          <span>{t("onboarding", "step")}</span>
          <span>{t("onboarding", "stepName")}</span>
        </div>
        <div className="track">
          <div className="fill" style={{ width: "33%" }} />
        </div>
      </header>

      <Loader query={query}>
        {(data) => (
          <>
            <div className="content content-loose">
              <div className="stack-sm">
                <h2 className="t-display">{t("onboarding", "heading")}</h2>
                <p className="t-body muted">{t("onboarding", "lead")}</p>
                <div className="band band-secondary mt-sm">
                  <Icon name="local-fire-department" size={19} />
                  <strong className="t-label">{t("onboarding", "streak")}</strong>
                </div>
                <p className="t-label muted">{t("onboarding", "streakHint")}</p>
              </div>

              {LANGUAGE_GROUPS.map(({ kind, title }) => {
                const group = data.languages.filter((l) => l.kind === kind);
                if (group.length === 0) return null;
                return (
                  <section key={kind}>
                    <SectionHeader title={t("onboarding", title)} trailing={`${group.length} ${t("onboarding", "languagesUnit")}`} />
                    <div className="options options-2" role="radiogroup" aria-label={t("onboarding", title)}>
                      {group.map((l) => {
                        const on = lang === l.slug;
                        return (
                          <button
                            key={l.slug}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            className={`choice items-start${on ? " on" : ""}`}
                            onClick={() => setLang(l.slug)}
                          >
                            <span className={`tile${on ? " tile-on" : ""}`}>
                              <Icon name={l.icon} size={21} />
                            </span>
                            <span className="grow stack-sm">
                              <span className="row">
                                <span className="t-subheading">{l.name}</span>
                                {l.popular ? <Chip label={t("onboarding", "popular")} tone="secondary" icon="star" /> : null}
                              </span>
                              <span className="t-label muted">
                                {l.region} · {l.tutors} {t("onboarding", "tutorsAvailable")}
                              </span>
                              <span className="t-caption muted">{l.blurb}</span>
                            </span>
                            <span className="radio" aria-hidden="true" />
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })}

              <section>
                <SectionHeader title={t("onboarding", "motivationsTitle")} trailing={t("onboarding", "multiSelect")} />
                <p className="t-label muted mb-md">{t("onboarding", "motivationsLead")}</p>
                <div className="row-wrap gap-sm">
                  {data.motivations.map((m) => (
                    <Chip key={m.id} label={m.label} selected={goals.includes(m.id)} icon={goals.includes(m.id) ? "check" : undefined} onClick={() => toggleGoal(m.id)} />
                  ))}
                </div>
              </section>

              <section>
                <div className="section-header items-center">
                  <h2 className="t-heading">{t("onboarding", "levelTitle")}</h2>
                  <Chip label={`${t("onboarding", "levelRecommendation")} ${level}`} tone="tertiary" />
                </div>
                <div className="options options-2" role="radiogroup" aria-label={t("onboarding", "levelTitle")}>
                  {data.levels.map((lv) => {
                    const on = level === lv.code;
                    return (
                      <button key={lv.code} type="button" role="radio" aria-checked={on} className={`choice items-start${on ? " on" : ""}`} onClick={() => setLevel(lv.code)}>
                        <span className="radio" aria-hidden="true" />
                        <span className="grow stack-sm gap-2xs">
                          <span className="t-label bold">
                            {lv.label} <span className="muted regular">({lv.code})</span>
                          </span>
                          <span className="t-caption muted">{lv.hint}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="row-top gap-sm t-label muted mt-md">
                  <Icon name="info-outline" size={18} />
                  {t("onboarding", "levelNote")}
                </p>
              </section>
            </div>
            <div className="footer-bar">
              <div className="footer-inner">
                {saveError ? <ErrorNote>{saveError}</ErrorNote> : null}
                <Button
                  full
                  busy={saving}
                  disabled={!lang}
                  icon={lang ? "arrow-forward" : undefined}
                  label={lang ? t("common", "continue") : t("onboarding", "ctaEmpty")}
                  onClick={submit}
                />
              </div>
            </div>
          </>
        )}
      </Loader>
    </div>
  );
}
