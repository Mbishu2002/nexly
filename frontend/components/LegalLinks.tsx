import { Text, View } from "react-native";
import { Button, Txt } from "./ui";
import { openUrl } from "@/lib/files";
import { useI18n } from "@/lib/i18n";
import { colors, spacing } from "@/lib/theme";

const SITE = (process.env.EXPO_PUBLIC_LANDING_URL || "https://nexly.app").replace(/\/$/, "");

function useLegal() {
  const { locale } = useI18n();
  const [terms, privacy] = locale === "fr" ? ["conditions", "confidentialite"] : ["en/terms", "en/privacy"];
  return { terms: () => void openUrl(`${SITE}/${terms}`), privacy: () => void openUrl(`${SITE}/${privacy}`) };
}

/** Terms and privacy, on the public site, in the reader's language. */
export function LegalLinks() {
  const { t } = useI18n();
  const open = useLegal();
  return (
    <View style={{ flexDirection: "row", gap: spacing.xl }}>
      <Button variant="text" tone="quiet" label={t("common", "terms")} onPress={open.terms} />
      <Button variant="text" tone="quiet" label={t("common", "privacy")} onPress={open.privacy} />
    </View>
  );
}

/** What carrying on means, as one sentence with its two links inside. */
export function LegalLine() {
  const { t } = useI18n();
  const open = useLegal();
  const link = (label: string, onPress: () => void) => (
    <Text key={label} accessibilityRole="link" onPress={onPress}>
      <Txt variant="label" color={colors.primary} style={{ fontWeight: "600" }}>
        {label}
      </Txt>
    </Text>
  );
  return (
    <Txt variant="label" muted>
      {t("auth", "agree")
        .split(/(\{terms\}|\{privacy\})/)
        .map((part) => (part === "{terms}" ? link(t("auth", "agreeTerms"), open.terms) : part === "{privacy}" ? link(t("auth", "agreePrivacy"), open.privacy) : part))}
    </Txt>
  );
}
