import { View } from "react-native";
import { Page } from "@/components/Screen";
import { Button, Empty } from "@/components/ui";
import { useI18n } from "@/lib/i18n";

export default function NotFound() {
  const { t } = useI18n();
  return (
    <Page>
      <View style={{ flex: 1, justifyContent: "center" }}>
        <Empty icon="search-off" action={<Button variant="text" label={t("common", "home")} to="/" style={{ alignSelf: "center" }} />}>
          {t("common", "notFound")}
        </Empty>
      </View>
    </Page>
  );
}
