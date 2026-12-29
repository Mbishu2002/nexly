import { useState } from "react";
import { errorText } from "@shared/errors";
import { IntroVideo } from "../../components/IntroVideo";
import { PhotoField } from "../../components/PhotoField";
import { TaughtLanguages } from "../../components/TaughtLanguages";
import { AppBar, Button, Callout, ErrorNote, Footer, Loader, Section, Switch } from "../../components/ui";
import { api, type Language, type TeacherEdit } from "../../lib/api";
import { useMutation, useQuery } from "../../lib/hooks";
import { useI18n } from "../../lib/i18n";

/* What learners see on the teacher's public page. */
export default function MeEdit() {
  const query = useQuery(async (o) => {
    const [me, options] = await Promise.all([api.getTeacherEdit(o), api.getOnboarding(o)]);
    return { me, languages: options.languages };
  });
  return (
    <div className="screen screen-narrow">
      <AppBar title="" fallback="/me" />
      <Loader query={query} skeleton="form" page>
        {({ me, languages }) => <Form key={me.id} me={me} languages={languages} onChange={query.refetch} />}
      </Loader>
    </div>
  );
}

function Form({ me, languages, onChange }: { me: TeacherEdit; languages: Language[]; onChange: () => void }) {
  const { t, locale } = useI18n();
  const [form, setForm] = useState({
    headline: me.headline,
    bio: me.bio,
    credential: me.credential,
    city: me.city,
    languages: me.languages.map(({ slug, level }) => ({ slug, level })),
  });
  const [saved, setSaved] = useState(false);
  const save = useMutation(api.updateTeacherEdit);
  const set = (patch: Partial<typeof form>) => {
    setForm((f) => ({ ...f, ...patch }));
    setSaved(false);
  };
  const complete = form.headline.trim() !== "" && form.city.trim() !== "" && form.languages.length > 0;

  return (
    <form
      className="grow stack-page"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!complete || !(await save.run(form))) return;
        setSaved(true);
        onChange();
      }}
    >
      <div className="content">
        <div className="stack-sm">
          <h1 className="t-title">{t("teacherEdit", "title")}</h1>
          <p className="t-body muted">{t("teacherEdit", "lead")}</p>
        </div>
        <PhotoField name={me.name} uri={me.avatar} onChange={onChange} />

        <div className="stack-form">
          <label className="field">
            <span className="label">{t("teacherEdit", "headline")}</span>
            <input className="input" maxLength={120} required value={form.headline} onChange={(e) => set({ headline: e.target.value })} />
            <span className="hint">{t("teacherEdit", "headlineHint")}</span>
          </label>
          <label className="field">
            <span className="label">{t("teacherEdit", "bio")}</span>
            <textarea className="textarea" rows={6} maxLength={1500} value={form.bio} onChange={(e) => set({ bio: e.target.value })} />
            <span className="hint">{t("teacherEdit", "bioHint")}</span>
          </label>
          <label className="field">
            <span className="label">{t("teacherEdit", "credential")}</span>
            <input className="input" maxLength={160} value={form.credential} onChange={(e) => set({ credential: e.target.value })} />
          </label>
          <label className="field">
            <span className="label">{t("teacherEdit", "city")}</span>
            <input className="input" maxLength={80} required autoComplete="address-level2" value={form.city} onChange={(e) => set({ city: e.target.value })} />
          </label>
        </div>

        <Section title={t("teacherEdit", "languages")}>
          <TaughtLanguages catalogue={languages} value={form.languages} onChange={(v) => set({ languages: v })} />
        </Section>

        <Section title={t("teacher", "videoTitle")}>
          <IntroVideo
            src={me.introVideo}
            save={async (introVideoAssetId) => {
              await api.updateTeacherEdit({ introVideoAssetId }, { locale });
              onChange();
            }}
          />
        </Section>

        <Hidden me={me} onChange={onChange} />
      </div>
      <Footer>
        {save.error ? <ErrorNote>{errorText(save.error, locale)}</ErrorNote> : null}
        {saved ? (
          <Callout icon="check-circle" tone="good">
            {t("teacherEdit", "saved")}
          </Callout>
        ) : null}
        <Button full type="submit" busy={save.pending} disabled={!complete} label={t("common", "save")} />
      </Footer>
    </form>
  );
}

/** Saved as soon as it is switched. */
function Hidden({ me, onChange }: { me: TeacherEdit; onChange: () => void }) {
  const { t, locale } = useI18n();
  const [hidden, setHidden] = useState(me.hidden);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <div className="row gap-lg">
        <span className="grow">
          <span className="t-body block">{t("teacherEdit", "hidden")}</span>
          <span className="t-label muted">{t("teacherEdit", "hiddenHint")}</span>
        </span>
        <Switch
          checked={hidden}
          label={t("teacherEdit", "hidden")}
          onChange={async (v) => {
            setHidden(v);
            setError(null);
            try {
              await api.updateTeacherEdit({ hidden: v }, { locale });
              onChange();
            } catch (e) {
              setHidden(!v);
              setError(errorText(e, locale));
            }
          }}
        />
      </div>
      {error ? <ErrorNote>{error}</ErrorNote> : null}
    </div>
  );
}
