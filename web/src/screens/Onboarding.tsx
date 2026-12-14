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
      <header className="appbar" style={{ flexDirection: "column", alignItems: "stretch", gap: 6, paddingBottom: 12 }}>
        <div className="row" style={{ minHeight: 48 }}>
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
        <div className="row t-label muted" style={{ justifyContent: "space-between" }}>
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
                <div className="band band-secondary" style={{ marginTop: 8, padding: "10px 12px", borderRadius: "var(--r-lg)" }}>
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
                    <div className="grid grid-2">
                      {group.map((l) => {
                        const on = lang === l.slug;
                        return (
                          <button
                            key={l.slug}
                            type="button"
                            className={`choice on2${on ? " on" : ""}`}
                            style={{ alignItems: "flex-start", borderRadius: "var(--r-xl)" }}
                            aria-pressed={on}
                            onClick={() => setLang(l.slug)}
                          >
                            <span className={`tile${on ? " tile-on" : ""}`}>
                              <Icon name={l.icon} size={21} />
                            </span>
                            <span className="grow stack-sm">
                              <span className="row">
                                <span className="t-subheading">{l.name}</span>
                                {l.popular ? <Chip label={t("onboarding", "popular")} tone="secondary" icon="star" /> : null}
                                {on ? <Icon name="check-circle" size={18} color="var(--primary)" className="push" /> : null}
                              </span>
                              <span className="t-label muted">
                                {l.region} · {l.tutors} {t("onboarding", "tutorsAvailable")}
                              </span>
                              <span className="t-caption muted">{l.blurb}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })}

              <section>
                <SectionHeader title={t("onboarding", "motivationsTitle")} trailing={t("onboarding", "multiSelect")} />
                <p className="t-label muted" style={{ marginBottom: 12 }}>{t("onboarding", "motivationsLead")}</p>
                <div className="grid grid-2" style={{ gap: 8 }}>
                  {data.motivations.map((m) => {
                    const on = goals.includes(m.id);
                    return (
                      <button key={m.id} type="button" className={`choice${on ? " on" : ""}`} aria-pressed={on} onClick={() => toggleGoal(m.id)} style={{ padding: "12px 14px" }}>
                        <span className="checkbox">{on ? <Icon name="check" size={13} /> : null}</span>
                        <span className={`t-body grow${on ? " bold" : ""}`}>{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section>
                <div className="section-header" style={{ alignItems: "center" }}>
                  <h2 className="t-heading">{t("onboarding", "levelTitle")}</h2>
                  <Chip label={`${t("onboarding", "levelRecommendation")} ${level}`} tone="tertiary" />
                </div>
                <div className="grid grid-2" style={{ gap: 8 }}>
                  {data.levels.map((lv) => {
                    const on = level === lv.code;
                    return (
                      <button key={lv.code} type="button" className={`choice${on ? " on" : ""}`} aria-pressed={on} onClick={() => setLevel(lv.code)} style={{ flexDirection: "column", alignItems: "flex-start", gap: 4, padding: 12 }}>
                        <span className="t-label bold">
                          {lv.label} <span className="muted regular">({lv.code})</span>
                        </span>
                        <span className="t-caption muted">{lv.hint}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="band band-neutral t-label muted" style={{ marginTop: 12, padding: 12, borderRadius: "var(--r-lg)" }}>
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
