import { useState } from "react";
import { errorText } from "@shared/errors";
import { Button, Chip, ErrorNote, Footer, Icon, Loader, LocaleToggle, RadioGroup } from "../components/ui";
import { api, type Onboarding as Options } from "../lib/api";
import { useMutation, useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { back, canGoBack, navigate } from "../lib/router";
import type { ScreenProps } from "../lib/screen";
import { markOnboarded } from "../lib/session";

/* First visit: which language, why, and how much of it already. One question
 * per view. From Profile (?edit=1) only the language is asked. */
const GROUPS = [
  { kind: "heritage", title: "languagesTitle" },
  { kind: "international", title: "internationalTitle" },
] as const;

const STEPS = 3;

export default function Onboarding({ query: params }: ScreenProps) {
  const editing = params.get("edit") === "1";
  const { t, fill, locale } = useI18n();
  const query = useQuery(async (o) => ({ options: await api.getOnboarding(o), level: editing ? (await api.getStudent(o)).level : "" }));
  const [step, setStep] = useState(1);
  const [language, setLanguage] = useState<string | null>(null);
  const [goals, setGoals] = useState<string[]>([]);
  const [level, setLevel] = useState<string | null>(null);
  const save = useMutation(async (input: { language: string; goals: string[]; level: string }) => {
    await api.saveOnboarding(input);
    return true;
  });

  const finish = () => {
    markOnboarded();
    if (editing) back("/profile");
    else navigate("/discover", { replace: true });
  };
  const goBack = () => (step > 1 ? setStep(step - 1) : back("/profile"));

  const last = editing || step === STEPS;
  const ready = step === 1 ? language !== null : step === 3 ? level !== null : true;

  return (
    <div className="screen screen-narrow">
      <header className="appbar">
        {step > 1 || editing || canGoBack() ? (
          <button type="button" className="icon-btn" onClick={goBack} aria-label={t("common", "back")}>
            <Icon name="arrow-back" />
          </button>
        ) : null}
        <span className="grow t-label muted">{editing ? null : fill(t("onboarding", "stepOf"), { n: step, total: STEPS })}</span>
        <LocaleToggle />
        {editing ? null : <Button variant="link" className="quiet" label={t("common", "skip")} onClick={finish} />}
      </header>

      <Loader query={query} skeleton="rows" page>
        {({ options, level: saved }) => (
          <>
            <div className="content content-tight" key={step}>
              {step === 1 ? (
                <Languages options={options} title={t("onboarding", editing ? "editHeading" : "heading")} value={language} onChange={setLanguage} />
              ) : step === 2 ? (
                <Goals options={options} value={goals} onChange={setGoals} />
              ) : (
                <Levels options={options} value={level} onChange={setLevel} />
              )}
            </div>
            <Footer>
              {save.error ? <ErrorNote>{errorText(save.error, locale)}</ErrorNote> : null}
              <Button
                full
                busy={save.pending}
                disabled={!ready}
                label={editing ? t("onboarding", "add") : last ? t("onboarding", "finish") : t("common", "continue")}
                onClick={async () => {
                  if (!last) {
                    setStep(step + 1);
                    window.scrollTo(0, 0);
                    return;
                  }
                  const known = options.levels.some((l) => l.code === saved) ? saved : options.levels[0].code;
                  if (await save.run({ language: language!, goals, level: level ?? known })) finish();
                }}
              />
            </Footer>
          </>
        )}
      </Loader>
    </div>
  );
}

function Languages({ options, title, value, onChange }: { options: Options; title: string; value: string | null; onChange: (slug: string) => void }) {
  const { t, fill } = useI18n();
  return (
    <>
      <h1 className="t-display">{title}</h1>
      <RadioGroup className="stack-lg" label={title}>
        {GROUPS.map((g) => (
          <div key={g.kind}>
            <h2 className="t-label muted">{t("onboarding", g.title)}</h2>
            <div className="options">
              {options.languages
                .filter((l) => l.kind === g.kind)
                .map((l) => (
                  <button key={l.slug} type="button" role="radio" aria-checked={value === l.slug} className={`choice${value === l.slug ? " on" : ""}`} onClick={() => onChange(l.slug)}>
                    <span className="radio" aria-hidden="true" />
                    <span className="grow stack-sm gap-2xs">
                      <span className="t-subheading">{l.name}</span>
                      <span className="t-label muted">
                        {l.region}
                        {l.tutors ? ` · ${l.tutors === 1 ? t("onboarding", "oneTutor") : fill(t("onboarding", "tutors"), { n: l.tutors })}` : ""}
                      </span>
                    </span>
                  </button>
                ))}
            </div>
          </div>
        ))}
      </RadioGroup>
    </>
  );
}

function Goals({ options, value, onChange }: { options: Options; value: string[]; onChange: (ids: string[]) => void }) {
  const { t } = useI18n();
  return (
    <>
      <div className="stack-sm">
        <h1 className="t-display">{t("onboarding", "motivationsTitle")}</h1>
        <p className="t-body muted">{t("onboarding", "motivationsLead")}</p>
      </div>
      <div className="row-wrap gap-sm">
        {options.motivations.map((m) => {
          const on = value.includes(m.id);
          return (
            <Chip key={m.id} label={m.label} selected={on} icon={on ? "check" : undefined} onClick={() => onChange(on ? value.filter((x) => x !== m.id) : [...value, m.id])} />
          );
        })}
      </div>
    </>
  );
}

function Levels({ options, value, onChange }: { options: Options; value: string | null; onChange: (code: string) => void }) {
  const { t } = useI18n();
  return (
    <>
      <div className="stack-sm">
        <h1 className="t-display">{t("onboarding", "levelTitle")}</h1>
        <p className="t-body muted">{t("onboarding", "levelNote")}</p>
      </div>
      <RadioGroup className="options" label={t("onboarding", "levelTitle")}>
        {options.levels.map((l) => (
          <button key={l.code} type="button" role="radio" aria-checked={value === l.code} className={`choice${value === l.code ? " on" : ""}`} onClick={() => onChange(l.code)}>
            <span className="radio" aria-hidden="true" />
            <span className="grow stack-sm gap-2xs">
              <span className="t-subheading">{l.label}</span>
              <span className="t-label muted">{l.hint}</span>
            </span>
            <span className="t-label muted">{l.code}</span>
          </button>
        ))}
      </RadioGroup>
    </>
  );
}
