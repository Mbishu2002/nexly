import { useState } from "react";
import { Linking, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { LegalLinks } from "@/components/LegalLinks";
import { Body } from "@/components/Screen";
import { SettingsPage } from "@/components/SettingsPage";
import { Button, Icon, Row, Section, Txt } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import { colors, spacing } from "@/lib/theme";

const SUPPORT_EMAIL = process.env.EXPO_PUBLIC_SUPPORT_EMAIL || "support@nexly.app";
/** The reporting answer, opened when arriving from "Safety". */
const SAFETY_FAQ = 3;

export default function Help() {
  const { t } = useI18n();
  const { topic } = useLocalSearchParams<{ topic?: string }>();
  const [open, setOpen] = useState<number | null>(topic === "safety" ? SAFETY_FAQ : null);
  const answers = t("settings", "faqAnswers");
  return (
    <SettingsPage title={t("settings", "helpTitle")}>
      <Body>
        <Section title={t("settings", "faqTitle")}>
          {t("settings", "faqQuestions").map((q, i) => (
            <View key={q}>
              <Row title={q} trailing={<Icon name={open === i ? "expand-less" : "expand-more"} size={20} color={colors.onSurfaceVariant} />} onPress={() => setOpen(open === i ? null : i)} />
              {open === i ? (
                <Txt muted style={{ paddingBottom: spacing.md }}>
                  {answers[i]}
                </Txt>
              ) : null}
            </View>
          ))}
        </Section>
        <Section title={t("settings", "contactTitle")}>
          <Txt muted>{t("settings", "contactBody")}</Txt>
          <Button variant="text" label={t("settings", "contactCta")} onPress={() => void Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() => {})} />
          <LegalLinks />
        </Section>
      </Body>
    </SettingsPage>
  );
}
