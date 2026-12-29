import { useState } from "react";
import { errorText } from "@shared/errors";
import { IntroVideo } from "../components/IntroVideo";
import { PhotoField } from "../components/PhotoField";
import { TaughtLanguages } from "../components/TaughtLanguages";
import { AppBar, Button, Callout, ErrorNote, Footer, Icon, Loader, Success } from "../components/ui";
import { api, type Application, type ApplicationInput, type Language, type TaughtLanguageInput } from "../lib/api";
import { useMutation, useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { back, Link } from "../lib/router";

type Draft = { headline: string; bio: string; city: string; credential: string; languages: TaughtLanguageInput[]; charter: boolean };

/* Becoming a teacher, one step at a time: who you are, what you teach, a
 * video, then the charter. Each step is saved as a draft on the server. */
export default function Apply() {
  const { t } = useI18n();
  const query = useQuery(async (o) => {
    const [app, student, options] = await Promise.all([api.getApplication(o), api.getStudent(o), api.getOnboarding(o)]);
    return { app, name: student.name, isTeacher: student.isTeacher, languages: options.languages };
  });
  return (
    <div className="screen screen-narrow">
      <Loader query={query} skeleton="form" page bar={<AppBar title="" fallback="/profile" />}>
        {({ app, name, isTeacher, languages }) =>
          isTeacher || app.status === "approved" ? (
            <Success icon={<Icon name="how-to-reg" size={40} />} title={t("apply", "approvedTitle")} body={t("apply", "approvedBody")}>
              <Button full label={t("profile", "teacherSpace")} to="/schedule" />
              <Button variant="link" className="quiet" label={t("teacherEdit", "title")} to="/me/edit" />
            </Success>
          ) : app.status === "pending" ? (
            <Pending app={app} />
          ) : (
            <Steps app={app} name={name} languages={languages} onChange={query.refetch} />
          )
        }
      </Loader>
    </div>
  );
}

function Pending({ app }: { app: Application }) {
  const { t } = useI18n();
  return (
    <Success icon={<Icon name="hourglass-top" size={40} />} tone="primary" title={t("apply", "doneTitle")} body={t("apply", "doneBody")}>
      <dl className="facts pending-facts">
        <div>
          <dt className="t-label muted">{t("teacherEdit", "headline")}</dt>
          <dd className="t-label semibold">{app.profile.headline}</dd>
        </div>
        <div>
          <dt className="t-label muted">{t("teacherEdit", "languages")}</dt>
          <dd className="t-label semibold">{app.languages.map((l) => l.name).join(", ")}</dd>
        </div>
      </dl>
      <Button full label={t("apply", "backToProfile")} to="/profile" />
    </Success>
  );
}

const STEPS = ["profile", "languages", "video", "charter"] as const;

function Steps({ app, name, languages, onChange }: { app: Application; name: string; languages: Language[]; onChange: () => void }) {
  const { t, fill, locale } = useI18n();
  // Pick up at the first step that is not finished.
  const [step, setStep] = useState(() => Math.max(0, app.steps.findIndex((s) => !s.done)));
  const [form, setForm] = useState<Draft>({
    headline: app.profile.headline,
    bio: app.profile.bio,
    city: app.profile.city,
    credential: app.profile.credential,
    languages: app.languages.map(({ slug, level }) => ({ slug, level })),
    charter: app.charterAccepted,
  });
  const set = (patch: Partial<Draft>) => setForm((f) => ({ ...f, ...patch }));
  const save = useMutation(api.saveApplication);
  const submit = useMutation(async (_: void) => api.submitApplication());

  const bioLeft = app.minBioChars - form.bio.trim().length;
  const valid = [
    form.headline.trim() !== "" && form.city.trim() !== "" && bioLeft <= 0,
    form.languages.length > 0,
    Boolean(app.video.assetId),
    form.charter,
  ];
  const parts: ApplicationInput[] = [
    { headline: form.headline, bio: form.bio, city: form.city, credential: form.credential },
    { languages: form.languages },
    {},
    { charter: form.charter },
  ];
  const last = step === STEPS.length - 1;
  // Something left undone in an earlier step.
  const unfinished = last ? valid.findIndex((v) => !v) : -1;

  const go = (to: number) => {
    setStep(to);
    window.scrollTo(0, 0);
  };
  const next = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid[step]) return;
    if (!(await save.run(parts[step]))) return;
    if (!last) return go(step + 1);
    if (unfinished >= 0) return go(unfinished);
    if (await submit.run(undefined)) onChange();
  };
  const error = submit.error ?? save.error;

  return (
    <form className="grow stack-page" onSubmit={next}>
      <header className="appbar">
        <button type="button" className="icon-btn" aria-label={t("common", "back")} onClick={() => (step ? go(step - 1) : back("/profile"))}>
          <Icon name="arrow-back" />
        </button>
        <span className="grow t-label muted">{fill(t("onboarding", "stepOf"), { n: step + 1, total: STEPS.length })}</span>
        <Button variant="link" className="quiet" label={t("profile", "settingHelp")} to="/settings/help" />
      </header>
      <div className="content content-tight" key={step}>
        <div className="stack-sm">
          <h1 className="t-title">{t("apply", `${STEPS[step]}Step`)}</h1>
          <p className="t-body muted">{t("apply", `${STEPS[step]}Lead`)}</p>
        </div>
        {app.status === "rejected" ? (
          <Callout icon="info">
            <strong className="block">{t("apply", "rejectedTitle")}</strong>
            {app.note || t("apply", "rejectedBody")}
          </Callout>
        ) : null}

        {step === 0 ? (
          <>
            <PhotoField name={name} uri={app.profile.avatar} onChange={onChange} />
            <div className="stack-form">
              <label className="field">
                <span className="label">{t("teacherEdit", "headline")}</span>
                <input className="input" maxLength={120} value={form.headline} onChange={(e) => set({ headline: e.target.value })} />
                <span className="hint">{t("teacherEdit", "headlineHint")}</span>
              </label>
              <label className="field">
                <span className="label">{t("teacherEdit", "bio")}</span>
                <textarea className="textarea" rows={6} maxLength={1500} value={form.bio} onChange={(e) => set({ bio: e.target.value })} />
                <span className="hint">{bioLeft > 0 ? fill(t("apply", "bioLeft"), { n: bioLeft }) : t("teacherEdit", "bioHint")}</span>
              </label>
              <label className="field">
                <span className="label">{t("teacherEdit", "city")}</span>
                <input className="input" maxLength={80} autoComplete="address-level2" value={form.city} onChange={(e) => set({ city: e.target.value })} />
              </label>
              <label className="field">
                <span className="label">
                  {t("teacherEdit", "credential")} <span className="regular">({t("common", "optional")})</span>
                </span>
                <input className="input" maxLength={160} value={form.credential} onChange={(e) => set({ credential: e.target.value })} />
              </label>
            </div>
          </>
        ) : step === 1 ? (
          <TaughtLanguages catalogue={languages} value={form.languages} onChange={(v) => set({ languages: v })} />
        ) : step === 2 ? (
          <>
            <ul className="bullets t-body">
              {app.guidance.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
            <IntroVideo
              assetId={app.video.assetId}
              save={async (assetId) => {
                await api.attachApplicationVideo({ assetId }, { locale });
                onChange();
              }}
            />
          </>
        ) : (
          <>
            <p className="t-body">{t("apply", "charterBody")}</p>
            <div className="options">
              <button type="button" role="checkbox" aria-checked={form.charter} className={`choice${form.charter ? " on" : ""}`} onClick={() => set({ charter: !form.charter })}>
                <span className="checkbox">{form.charter ? <Icon name="check" size={14} /> : null}</span>
                <span className="t-body">{t("apply", "charterAccept")}</span>
              </button>
            </div>
            <p className="t-label muted">
              {t("apply", "encryptionNote")} <Link to="/settings/help">{t("profile", "settingHelp")}</Link>
            </p>
          </>
        )}
      </div>
      <Footer>
        {error ? <ErrorNote>{errorText(error, locale)}</ErrorNote> : null}
        <Button
          full
          type="submit"
          busy={save.pending || submit.pending}
          disabled={!valid[step]}
          label={last ? (unfinished >= 0 && unfinished !== step ? t("apply", "finishSteps") : t("apply", "cta")) : t("common", "continue")}
        />
      </Footer>
    </form>
  );
}
