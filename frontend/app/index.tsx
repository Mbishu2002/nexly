import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Chip, Icon, SectionHeader, Txt } from "@/components/ui";
import { Loader, LocaleToggle } from "@/components/Screen";
import { api, useQuery } from "@/hooks/useApi";
import { hasOnboarded, markOnboarded } from "@/lib/auth/session";
import { useI18n } from "@/lib/i18n";
import { colors, radius, spacing, layout, border } from "@/lib/theme";

/* First-run language choice, and the "add a language" flow from Profile
 * (`/?edit=1`). Returning users skip straight to Discover. */
/** Onboarding lists Cameroonian languages first, then the international ones. */
const LANGUAGE_GROUPS = [
  { kind: "heritage", title: "languagesTitle" },
  { kind: "international", title: "internationalTitle" },
] as const;

export default function OnboardingGate() {
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const [done, setDone] = useState<boolean | null>(edit ? false : null);

  useEffect(() => {
    if (!edit) hasOnboarded().then(setDone);
  }, [edit]);

  if (done === null) return <View style={s.root} />;
  if (done) return <Redirect href="/discover" />;
  return <Onboarding editing={Boolean(edit)} />;
}

function Onboarding({ editing }: { editing: boolean }) {
  const router = useRouter();
  const { t } = useI18n();
  const query = useQuery((o) => api.getOnboarding(o));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const finish = async () => {
    await markOnboarded();
    if (editing && router.canGoBack()) router.back();
    else router.replace("/discover");
  };

  const submit = async () => {
    if (!lang) return;
    setSaving(true);
    setSaveError(null);
    try {
      await api.saveOnboarding({ language: lang, goals, level });
      await finish();
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const [lang, setLang] = useState<string | null>(null);
  const [goals, setGoals] = useState<string[]>([]);
  const [level, setLevel] = useState("A0");

  const toggleGoal = (id: string) =>
    setGoals((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  return (
    <SafeAreaView style={s.root} edges={["top"]}>
      <View style={s.header}>
        <View style={s.headerRow}>
          {router.canGoBack() ? (
            <Pressable
              hitSlop={8}
              style={s.iconBtn}
              onPress={() => router.back()}
              accessibilityLabel={t("common", "back")}
            >
              <Icon name="arrow-back" size={22} />
            </Pressable>
          ) : null}
          <Txt variant="heading">{t("onboarding", "title")}</Txt>
          <View style={s.headerRight}>
            <LocaleToggle />
            <Pressable onPress={finish}>
              <Txt variant="subheading" color={colors.primary}>
                {t("common", "skip")}
              </Txt>
            </Pressable>
          </View>
        </View>
        <View style={s.progressRow}>
          <Txt variant="label" color={colors.onSurfaceVariant}>
            {t("onboarding", "step")}
          </Txt>
          <Txt variant="label" color={colors.onSurfaceVariant}>
            {t("onboarding", "stepName")}
          </Txt>
        </View>
        <View style={s.track}>
          <View style={s.fill} />
        </View>
      </View>

      <Loader query={query}>
        {(data) => (
          <>
            <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
              <View style={s.intro}>
                <Txt variant="display">{t("onboarding", "heading")}</Txt>
                <Txt variant="body" color={colors.onSurfaceVariant} style={s.lead}>
                  {t("onboarding", "lead")}
                </Txt>

                <View style={s.streak}>
                  <Icon name="local-fire-department" size={19} color={colors.onSecondaryFixed} />
                  <Txt variant="label" color={colors.onSecondaryFixed} style={{ fontWeight: "700" }}>
                    {t("onboarding", "streak")}
                  </Txt>
                </View>
                <Txt variant="label" color={colors.onSurfaceVariant}>
                  {t("onboarding", "streakHint")}
                </Txt>
              </View>

              {LANGUAGE_GROUPS.map(({ kind, title }) => {
                const group = data.languages.filter((l) => l.kind === kind);
                if (group.length === 0) return null;
                return (
                  <View key={kind}>
                    <SectionHeader
                      title={t("onboarding", title)}
                      trailing={`${group.length} ${t("onboarding", "languagesUnit")}`}
                    />
                    <View style={{ gap: spacing.md }}>
                      {group.map((l) => {
                        const on = lang === l.slug;
                        return (
                          <Pressable
                            key={l.slug}
                            onPress={() => setLang(l.slug)}
                            style={({ pressed }) => [
                              s.langCard,
                              on && s.langCardOn,
                              pressed && { opacity: 0.8 },
                            ]}
                          >
                            <View style={[s.langIcon, on && { backgroundColor: colors.primary }]}>
                              <Icon
                                name={l.icon}
                                size={21}
                                color={on ? colors.onPrimary : colors.primary}
                              />
                            </View>
                            <View style={{ flex: 1, gap: spacing.xs }}>
                              <View style={s.langTitleRow}>
                                <Txt variant="subheading">{l.name}</Txt>
                                {l.popular ? (
                                  <Chip label={t("onboarding", "popular")} tone="secondary" icon="star" />
                                ) : null}
                                {on ? (
                                  <Icon
                                    name="check-circle"
                                    size={18}
                                    color={colors.primary}
                                    style={{ marginLeft: "auto" }}
                                  />
                                ) : null}
                              </View>
                              <Txt variant="label" color={colors.onSurfaceVariant}>
                                {l.region} · {l.tutors} {t("onboarding", "tutorsAvailable")}
                              </Txt>
                              <Txt variant="caption" color={colors.onSurfaceVariant} style={s.langBlurb}>
                                {l.blurb}
                              </Txt>
                            </View>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                );
              })}

              <View>
                <SectionHeader
                  title={t("onboarding", "motivationsTitle")}
                  trailing={t("onboarding", "multiSelect")}
                />
                <Txt variant="label" color={colors.onSurfaceVariant} style={{ marginBottom: spacing.md }}>
                  {t("onboarding", "motivationsLead")}
                </Txt>
                <View style={{ gap: spacing.sm }}>
                  {data.motivations.map((m) => {
                    const on = goals.includes(m.id);
                    return (
                      <Pressable
                        key={m.id}
                        onPress={() => toggleGoal(m.id)}
                        style={({ pressed }) => [s.goal, on && s.goalOn, pressed && { opacity: 0.8 }]}
                      >
                        <View style={[s.checkbox, on && s.checkboxOn]}>
                          {on ? <Icon name="check" size={13} color={colors.onPrimary} /> : null}
                        </View>
                        <Txt
                          variant="body"
                          color={on ? colors.onPrimaryFixed : colors.onSurfaceVariant}
                          style={{ flex: 1, fontWeight: on ? "600" : "400" }}
                        >
                          {m.label}
                        </Txt>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View>
                <View style={s.levelHeader}>
                  <Txt variant="heading">{t("onboarding", "levelTitle")}</Txt>
                  <Chip
                    label={`${t("onboarding", "levelRecommendation")} ${level}`}
                    tone="tertiary"
                  />
                </View>
                <View style={s.levelGrid}>
                  {data.levels.map((lv) => {
                    const on = level === lv.code;
                    return (
                      <Pressable
                        key={lv.code}
                        onPress={() => setLevel(lv.code)}
                        style={({ pressed }) => [s.level, on && s.levelOn, pressed && { opacity: 0.8 }]}
                      >
                        <Txt variant="label" style={{ fontWeight: "700" }}>
                          {lv.label}{" "}
                          <Txt variant="label" color={colors.onSurfaceVariant}>
                            ({lv.code})
                          </Txt>
                        </Txt>
                        <Txt variant="caption" color={colors.onSurfaceVariant}>
                          {lv.hint}
                        </Txt>
                      </Pressable>
                    );
                  })}
                </View>
                <View style={s.note}>
                  <Txt variant="label" color={colors.onSurfaceVariant}>
                    {t("onboarding", "levelNote")}
                  </Txt>
                </View>
              </View>
            </ScrollView>

            <SafeAreaView edges={["bottom"]} style={s.footer}>
              {saveError ? (
                <Txt variant="label" color={colors.error} style={{ marginBottom: spacing.sm }}>
                  {saveError}
                </Txt>
              ) : null}
              <Button
                full
                label={lang ? t("common", "continue") : t("onboarding", "ctaEmpty")}
                icon={lang ? "arrow-forward" : undefined}
                disabled={!lang || saving}
                onPress={submit}
              />
            </SafeAreaView>
          </>
        )}
      </Loader>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  header: { paddingHorizontal: layout.gutter, paddingBottom: spacing.md, backgroundColor: colors.surface },
  headerRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, height: 48 },
  iconBtn: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  headerRight: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginLeft: "auto" },
  progressRow: { flexDirection: "row", justifyContent: "space-between", marginTop: spacing.xs },
  track: {
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceContainerHigh,
    marginTop: spacing.sm,
    overflow: "hidden",
  },
  fill: { height: "100%", width: "33%", borderRadius: radius.pill, backgroundColor: colors.primary },

  scroll: { paddingHorizontal: layout.gutter, paddingBottom: layout.footerClearance, gap: layout.section },
  intro: { gap: spacing.sm, paddingTop: spacing.sm },
  lead: {},
  streak: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.secondaryFixed,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    marginTop: spacing.sm,
  },

  langCard: {
    flexDirection: "row",
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: border.hairline,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surfaceContainerLow,
  },
  langCardOn: { borderColor: colors.primary, backgroundColor: colors.primaryFixed, borderWidth: border.strong },
  langIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceContainerHigh,
  },
  langTitleRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  langBlurb: {},

  goal: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    borderWidth: border.hairline,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surfaceContainerLow,
  },
  goalOn: { borderColor: colors.primary, backgroundColor: colors.primaryFixed },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: radius.xs,
    borderWidth: border.strong,
    borderColor: colors.outline,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxOn: { borderColor: colors.primary, backgroundColor: colors.primary },

  levelHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.md,
  },
  levelGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  level: {
    width: "48%",
    flexGrow: 1,
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: border.hairline,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surfaceContainerLow,
  },
  levelOn: { borderColor: colors.primary, backgroundColor: colors.primaryFixed },
  note: {
    marginTop: spacing.md,
    backgroundColor: colors.surfaceContainer,
    borderRadius: radius.lg,
    padding: spacing.md,
  },

  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: border.hairline,
    borderTopColor: colors.outlineVariant,
  },
});
