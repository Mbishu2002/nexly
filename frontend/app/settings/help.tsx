import { useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppBar } from "@/components/AppBar";
import { Button, Card, Icon, SectionHeader, Txt } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import { colors, spacing, layout, border } from "@/lib/theme";

const SUPPORT_EMAIL = process.env.EXPO_PUBLIC_SUPPORT_EMAIL || "support@nexly.app";
/** Index of the reporting answer, opened when arriving from "Safety". */
const SAFETY_FAQ = 3;

export default function HelpScreen() {
  const { t } = useI18n();
  const { topic } = useLocalSearchParams<{ topic?: string }>();
  const [open, setOpen] = useState<number | null>(topic === "safety" ? SAFETY_FAQ : null);

  const questions = t("settings", "faqQuestions");
  const answers = t("settings", "faqAnswers");

  return (
    <SafeAreaView style={s.root} edges={["top"]}>
      <AppBar title={t("settings", "helpTitle")} />
      <ScrollView contentContainerStyle={s.scroll}>
        <View>
          <SectionHeader title={t("settings", "faqTitle")} />
          <Card style={{ padding: 0, overflow: "hidden" }}>
            {questions.map((q, i) => (
              <Pressable
                key={q}
                onPress={() => setOpen(open === i ? null : i)}
                style={[s.item, i < questions.length - 1 && s.divider]}
              >
                <View style={s.q}>
                  <Txt variant="body" style={{ flex: 1, fontWeight: "600" }}>
                    {q}
                  </Txt>
                  <Icon
                    name={open === i ? "expand-less" : "expand-more"}
                    size={20}
                    color={colors.onSurfaceVariant}
                  />
                </View>
                {open === i ? (
                  <Txt variant="body" color={colors.onSurfaceVariant}>
                    {answers[i]}
                  </Txt>
                ) : null}
              </Pressable>
            ))}
          </Card>
        </View>

        <Card style={{ gap: spacing.md }}>
          <Txt variant="subheading">{t("settings", "contactTitle")}</Txt>
          <Txt variant="caption" color={colors.onSurfaceVariant}>
            {t("settings", "contactBody")}
          </Txt>
          <Button
            variant="tonal"
            icon="mail-outline"
            label={t("settings", "contactCta")}
            onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)}
          />
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  scroll: { padding: layout.gutter, paddingBottom: layout.scrollEnd, gap: layout.section },
  item: { padding: spacing.lg, gap: spacing.sm },
  q: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  divider: { borderBottomWidth: border.hairline, borderBottomColor: colors.outlineVariant },
});
