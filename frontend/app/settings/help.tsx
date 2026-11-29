import { useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppBar } from "@/components/AppBar";
import { Button, Card, Icon, SectionHeader, Txt } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import { colors } from "@/lib/theme";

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

        <Card style={{ gap: 10 }}>
          <Txt variant="subheading">{t("settings", "contactTitle")}</Txt>
          <Txt variant="caption" color={colors.onSurfaceVariant} style={{ fontWeight: "400" }}>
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
  scroll: { padding: 16, paddingBottom: 40, gap: 20 },
  item: { padding: 14, gap: 8 },
  q: { flexDirection: "row", alignItems: "center", gap: 8 },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.outlineVariant },
});
