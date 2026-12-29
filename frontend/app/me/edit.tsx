import { useState } from "react";
import { View } from "react-native";
import { AppBar } from "@/components/AppBar";
import { IntroVideo } from "@/components/IntroVideo";
import { PhotoField } from "@/components/PhotoField";
import { Body, Footer, Loader, Page } from "@/components/Screen";
import { TaughtLanguages } from "@/components/TaughtLanguages";
import { Button, Callout, ErrorNote, Field, Section, SwitchRow, Txt } from "@/components/ui";
import { api, useMutation, useQuery } from "@/hooks/useApi";
import { errorText } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { spacing } from "@/lib/theme";
import type { Language, TeacherEdit } from "@/lib/api/types";

/* What learners see on the teacher's public page. */
export default function MeEdit() {
  const query = useQuery(async (o) => {
    const [me, options] = await Promise.all([api.getTeacherEdit(o), api.getOnboarding(o)]);
    return { me, languages: options.languages };
  });
  return (
    <Page>
      <AppBar fallback="/me" />
      <Loader query={query} skeleton="form" page>
        {({ me, languages }) => <Form key={me.id} me={me} languages={languages} onChange={query.refetch} />}
      </Loader>
    </Page>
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
    <>
      <Body>
        <View style={{ gap: spacing.xs }}>
          <Txt variant="title">{t("teacherEdit", "title")}</Txt>
          <Txt muted>{t("teacherEdit", "lead")}</Txt>
        </View>
        <PhotoField name={me.name} uri={me.avatar} onChange={onChange} />
        <View style={{ gap: spacing.xl }}>
          <Field label={t("teacherEdit", "headline")} hint={t("teacherEdit", "headlineHint")} maxLength={120} value={form.headline} onChangeText={(headline) => set({ headline })} />
          <Field label={t("teacherEdit", "bio")} hint={t("teacherEdit", "bioHint")} multiline maxLength={1500} value={form.bio} onChangeText={(bio) => set({ bio })} />
          <Field label={t("teacherEdit", "credential")} maxLength={160} value={form.credential} onChangeText={(credential) => set({ credential })} />
          <Field label={t("teacherEdit", "city")} maxLength={80} value={form.city} onChangeText={(city) => set({ city })} />
        </View>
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
      </Body>
      <Footer>
        {save.error ? <ErrorNote>{errorText(save.error, locale)}</ErrorNote> : null}
        {saved ? (
          <Callout icon="check-circle" tone="good">
            {t("teacherEdit", "saved")}
          </Callout>
        ) : null}
        <Button
          full
          busy={save.pending}
          disabled={!complete}
          label={t("common", "save")}
          onPress={async () => {
            if (!(await save.run(form))) return;
            setSaved(true);
            onChange();
          }}
        />
      </Footer>
    </>
  );
}

/** Saved as soon as it is switched. */
function Hidden({ me, onChange }: { me: TeacherEdit; onChange: () => void }) {
  const { t, locale } = useI18n();
  const [hidden, setHidden] = useState(me.hidden);
  const [error, setError] = useState<string | null>(null);
  return (
    <View>
      <SwitchRow
        title={t("teacherEdit", "hidden")}
        hint={t("teacherEdit", "hiddenHint")}
        checked={hidden}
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
      {error ? <ErrorNote>{error}</ErrorNote> : null}
    </View>
  );
}
