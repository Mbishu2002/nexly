import { View } from "react-native";
import { Button } from "./ui";
import { openUrl } from "@/lib/files";
import { useI18n } from "@/lib/i18n";
import { spacing } from "@/lib/theme";

const SITE = (process.env.EXPO_PUBLIC_LANDING_URL || "https://nexly.app").replace(/\/$/, "");

/** Terms and privacy, on the public site, in the reader's language. */
export function LegalLinks() {
  const { t, locale } = useI18n();
  const [terms, privacy] = locale === "fr" ? ["conditions", "confidentialite"] : ["en/terms", "en/privacy"];
  return (
    <View style={{ flexDirection: "row", gap: spacing.xl }}>
      <Button variant="text" tone="quiet" label={t("common", "terms")} onPress={() => void openUrl(`${SITE}/${terms}`)} />
      <Button variant="text" tone="quiet" label={t("common", "privacy")} onPress={() => void openUrl(`${SITE}/${privacy}`)} />
    </View>
  );
}
