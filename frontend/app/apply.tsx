import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { AppBar, useBack } from "@/components/AppBar";
import { IntroVideo } from "@/components/IntroVideo";
import { PhotoField } from "@/components/PhotoField";
import { Body, Footer, Loader, Page } from "@/components/Screen";
import { TaughtLanguages } from "@/components/TaughtLanguages";
import { Button, Callout, Choice, ErrorNote, Facts, Field, Success, Txt } from "@/components/ui";
import { api, useMutation, useQuery } from "@/hooks/useApi";
import { errorText } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { colors, spacing } from "@/lib/theme";
import type { Application, ApplicationInput, Language, TaughtLanguageInput } from "@/lib/api/types";

type Draft = { headline: string; bio: string; city: string; credential: string; languages: TaughtLanguageInput[]; charter: boolean };

/* Becoming a teacher, one step at a time: who you are, what you teach, a
 * video, then the charter. Each step is saved as a draft on the server. */
export default function Apply() {
  const { t } = useI18n();
  const router = useRouter();
  const query = useQuery(async (o) => {
    const [app, student, options] = await Promise.all([api.getApplication(o), api.getStudent(o), api.getOnboarding(o)]);
    return { app, name: student.name, isTeacher: student.isTeacher, languages: options.languages };
  });
  return (
    <Page>
      <Loader query={query} skeleton="form" page bar>
        {({ app, name, isTeacher, languages }) =>
          isTeacher || app.status === "approved" ? (
            <Success icon="how-to-reg" title={t("apply", "approvedTitle")} body={t("apply", "approvedBody")}>
              <Button full label={t("profile", "teacherSpace")} onPress={() => router.replace("/schedule")} />
              <Button variant="text" tone="quiet" label={t("teacherEdit", "title")} onPress={() => router.replace("/me/edit")} />
            </Success>
          ) : app.status === "pending" ? (
            <Success icon="hourglass-top" tone="primary" title={t("apply", "doneTitle")} body={t("apply", "doneBody")}>
              <Facts
                items={[
                  { label: t("teacherEdit", "headline"), value: app.profile.headline },
                  { label: t("teacherEdit", "languages"), value: app.languages.map((l) => l.name).join(", ") },
                ]}
              />
              <Button full label={t("apply", "backToProfile")} onPress={() => router.dismissTo("/profile")} />
            </Success>
          ) : (
            <Steps app={app} name={name} languages={languages} onChange={query.refetch} />
          )
        }
      </Loader>
    </Page>
  );
}

const STEPS = ["profile", "languages", "video", "charter"] as const;

function Steps({ app, name, languages, onChange }: { app: Application; name: string; languages: Language[]; onChange: () => void }) {
  const { t, fill, locale } = useI18n();
  const back = useBack("/profile");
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
  const valid = [form.headline.trim() !== "" && form.city.trim() !== "" && bioLeft <= 0, form.languages.length > 0, Boolean(app.video.assetId), form.charter];
  const parts: ApplicationInput[] = [
    { headline: form.headline, bio: form.bio, city: form.city, credential: form.credential },
    { languages: form.languages },
    {},
    { charter: form.charter },
  ];
  const last = step === STEPS.length - 1;
  // Something left undone in an earlier step.
  const unfinished = last ? valid.findIndex((v) => !v) : -1;

  const next = async () => {
    if (!(await save.run(parts[step]))) return;
    if (!last) return setStep(step + 1);
    if (unfinished >= 0) return setStep(unfinished);
    if (await submit.run(undefined)) onChange();
  };
  const error = submit.error ?? save.error;

  return (
    <>
      <AppBar onBack={step ? () => setStep(step - 1) : back} trailing={<Button variant="text" tone="quiet" label={t("profile", "settingHelp")} to="/settings/help" />}>
        <Txt variant="label" muted style={{ flex: 1 }}>
          {fill(t("onboarding", "stepOf"), { n: step + 1, total: STEPS.length })}
        </Txt>
      </AppBar>
      <Body tight resetKey={step}>
        <View style={{ gap: spacing.xs }}>
          <Txt variant="title">{t("apply", `${STEPS[step]}Step`)}</Txt>
          <Txt muted>{t("apply", `${STEPS[step]}Lead`)}</Txt>
        </View>
        {app.status === "rejected" ? <Callout icon="info">{`${t("apply", "rejectedTitle")}. ${app.note || t("apply", "rejectedBody")}`}</Callout> : null}

        {step === 0 ? (
          <>
            <PhotoField name={name} uri={app.profile.avatar} onChange={onChange} />
            <Field label={t("teacherEdit", "headline")} hint={t("teacherEdit", "headlineHint")} maxLength={120} value={form.headline} onChangeText={(headline) => set({ headline })} />
            <Field
              label={t("teacherEdit", "bio")}
              hint={bioLeft > 0 ? fill(t("apply", "bioLeft"), { n: bioLeft }) : t("teacherEdit", "bioHint")}
              multiline
              maxLength={1500}
              value={form.bio}
              onChangeText={(bio) => set({ bio })}
            />
            <Field label={t("teacherEdit", "city")} maxLength={80} value={form.city} onChangeText={(city) => set({ city })} />
            <Field label={`${t("teacherEdit", "credential")} (${t("common", "optional")})`} maxLength={160} value={form.credential} onChangeText={(credential) => set({ credential })} />
          </>
        ) : step === 1 ? (
          <TaughtLanguages catalogue={languages} value={form.languages} onChange={(v) => set({ languages: v })} />
        ) : step === 2 ? (
          <>
            <View style={{ gap: spacing.sm }}>
              {app.guidance.map((g) => (
                <View key={g} style={{ flexDirection: "row", gap: spacing.md }}>
                  <Txt bold color={colors.tertiary}>
                    •
                  </Txt>
                  <Txt style={{ flex: 1 }}>{g}</Txt>
                </View>
              ))}
            </View>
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
            <Txt>{t("apply", "charterBody")}</Txt>
            <Choice multi title={t("apply", "charterAccept")} selected={form.charter} onPress={() => set({ charter: !form.charter })} />
            <Txt variant="label" muted>
              {t("apply", "encryptionNote")}
            </Txt>
          </>
        )}
      </Body>
      <Footer>
        {error ? <ErrorNote>{errorText(error, locale)}</ErrorNote> : null}
        <Button
          full
          busy={save.pending || submit.pending}
          disabled={!valid[step]}
          label={last ? t("apply", unfinished >= 0 && unfinished !== step ? "finishSteps" : "cta") : t("common", "continue")}
          onPress={next}
        />
      </Footer>
    </>
  );
}
