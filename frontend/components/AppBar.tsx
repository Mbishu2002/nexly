import { Pressable, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { Icon, Txt } from "./ui";
import { useI18n } from "@/lib/i18n";
import { spacing, layout } from "@/lib/theme";

/** The back-arrow header shared by every pushed stack screen. */
export function AppBar({ title, trailing }: { title: string; trailing?: React.ReactNode }) {
  const router = useRouter();
  const { t } = useI18n();

  return (
    <View style={s.bar}>
      <Pressable hitSlop={8} onPress={() => router.back()} accessibilityLabel={t("common", "back")}>
        <Icon name="arrow-back" size={22} />
      </Pressable>
      <Txt variant="subheading" numberOfLines={1} style={{ flex: 1 }}>
        {title}
      </Txt>
      {trailing}
    </View>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: layout.gutter, height: layout.appBarHeight },
});
