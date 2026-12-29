import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Redirect, useLocalSearchParams, useRouter, type Href } from "expo-router";
import { AppBar, useBack } from "@/components/AppBar";
import { Body, Footer, Loader, LocaleToggle, Page } from "@/components/Screen";
import { Button, Chip, Choice, ErrorNote, Txt } from "@/components/ui";
import { api, useMutation, useQuery } from "@/hooks/useApi";
import { markOnboarded } from "@/lib/auth/session";
import { errorText } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { homePath } from "@/lib/space";
import { colors, layout, spacing } from "@/lib/theme";
import type { Onboarding as Options } from "@/lib/api/types";

/* The way in. First launch asks which language, why, and how much of it
 * already, one question per view; anyone else goes to where they start.
 * From Profile (`/?edit=1`) only the language is asked. */
export default function Entry() {
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  // Undefined while finding out; null: ask the questions.
  const [home, setHome] = useState<Href | null | undefined>(edit ? null : undefined);
  useEffect(() => {
    if (!edit) homePath().then(setHome);
  }, [edit]);

  if (home === undefined) return <View style={{ flex: 1, backgroundColor: colors.surface }} />;
  if (home) return <Redirect href={home} />;
  return <Onboarding editing={Boolean(edit)} />;
}

const GROUPS = [
  { kind: "heritage", title: "languagesTitle" },
  { kind: "international", title: "internationalTitle" },
] as const;

const STEPS = 3;

function Onboarding({ editing }: { editing: boolean }) {
  const { t, fill, locale } = useI18n();
  const router = useRouter();
  const back = useBack("/profile");
  const query = useQuery(async (o) => ({ options: await api.getOnboarding(o), level: editing ? (await api.getStudent(o)).level : "" }));
  const [step, setStep] = useState(1);
  const [language, setLanguage] = useState<string | null>(null);
  const [goals, setGoals] = useState<string[]>([]);
  const [level, setLevel] = useState<string | null>(null);
  const save = useMutation(async (input: { language: string; goals: string[]; level: string }) => {
    await api.saveOnboarding(input);
    return true;
  });

  const finish = async () => {
    await markOnboarded();
    if (editing) back();
    else router.replace("/discover");
  };
  const last = editing || step === STEPS;
  const ready = step === 1 ? language !== null : step === 3 ? level !== null : true;
  const title = (
    <Txt variant="label" muted style={{ flex: 1 }}>
      {editing ? "" : fill(t("onboarding", "stepOf"), { n: step, total: STEPS })}
    </Txt>
  );
  const trailing = (
    <View style={s.trailing}>
      <LocaleToggle />
      {editing ? null : <Button variant="text" tone="quiet" label={t("common", "skip")} onPress={finish} />}
    </View>
  );

  return (
    <Page>
      {editing || step > 1 ? (
        <AppBar onBack={step > 1 ? () => setStep(step - 1) : back} trailing={trailing}>
          {title}
        </AppBar>
      ) : (
        <View style={s.bar}>
          {title}
          {trailing}
        </View>
      )}
      <Loader query={query} page>
        {({ options, level: saved }) => (
          <>
            <Body tight resetKey={step}>
              {step === 1 ? (
                <Languages options={options} title={t("onboarding", editing ? "editHeading" : "heading")} value={language} onChange={setLanguage} />
              ) : step === 2 ? (
                <>
                  <Heading title={t("onboarding", "motivationsTitle")} lead={t("onboarding", "motivationsLead")} />
                  <View style={s.chips}>
                    {options.motivations.map((m) => (
                      <Chip key={m.id} label={m.label} selected={goals.includes(m.id)} onPress={() => setGoals((g) => (g.includes(m.id) ? g.filter((x) => x !== m.id) : [...g, m.id]))} />
                    ))}
                  </View>
                </>
              ) : (
                <>
                  <Heading title={t("onboarding", "levelTitle")} lead={t("onboarding", "levelNote")} />
                  <View accessibilityRole="radiogroup">
                    {options.levels.map((l) => (
                      <Choice
                        key={l.code}
                        title={l.label}
                        meta={l.hint}
                        selected={level === l.code}
                        onPress={() => setLevel(l.code)}
                        trailing={
                          <Txt variant="label" muted>
                            {l.code}
                          </Txt>
                        }
                      />
                    ))}
                  </View>
                </>
              )}
            </Body>
            <Footer>
              {save.error ? <ErrorNote>{errorText(save.error, locale)}</ErrorNote> : null}
              <Button
                full
                busy={save.pending}
                disabled={!ready}
                label={editing ? t("onboarding", "add") : last ? t("onboarding", "finish") : t("common", "continue")}
                onPress={async () => {
                  if (!last) return setStep(step + 1);
                  const known = options.levels.some((l) => l.code === saved) ? saved : options.levels[0].code;
                  if (await save.run({ language: language!, goals, level: level ?? known })) await finish();
                }}
              />
            </Footer>
          </>
        )}
      </Loader>
    </Page>
  );
}

function Heading({ title, lead }: { title: string; lead: string }) {
  return (
    <View style={{ gap: spacing.xs }}>
      <Txt variant="display">{title}</Txt>
      <Txt muted>{lead}</Txt>
    </View>
  );
}

function Languages({ options, title, value, onChange }: { options: Options; title: string; value: string | null; onChange: (slug: string) => void }) {
  const { t, fill } = useI18n();
  return (
    <>
      <Txt variant="display">{title}</Txt>
      {GROUPS.map((g) => (
        <View key={g.kind} accessibilityRole="radiogroup">
          <Txt variant="label" muted>
            {t("onboarding", g.title)}
          </Txt>
          {options.languages
            .filter((l) => l.kind === g.kind)
            .map((l) => (
              <Choice
                key={l.slug}
                title={l.name}
                meta={[l.region, l.tutors ? (l.tutors === 1 ? t("onboarding", "oneTutor") : fill(t("onboarding", "tutors"), { n: l.tutors })) : ""].filter(Boolean).join(" · ")}
                selected={value === l.slug}
                onPress={() => onChange(l.slug)}
              />
            ))}
        </View>
      ))}
    </>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", paddingHorizontal: layout.gutter, height: layout.appBarHeight },
  trailing: { flexDirection: "row", alignItems: "center", gap: spacing.lg },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
});
