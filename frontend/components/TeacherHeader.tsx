import { StyleSheet, View } from "react-native";
import { Txt } from "./ui";
import { Bell, LocaleToggle } from "./Screen";
import Logo from "./Logo";
import { useI18n } from "@/lib/i18n";
import { colors, layout, radius, spacing } from "@/lib/theme";

/** The top of the teacher tabs: which space this is, then the page's title. */
export default function TeacherHeader({ title }: { title: string }) {
  const { t } = useI18n();
  return (
    <>
      <View style={s.bar}>
        <Logo size={26} />
        <Txt variant="subheading">Nexly</Txt>
        <View style={s.tag}>
          <Txt variant="micro" color={colors.onSecondaryFixed}>
            {t("common", "teacherTag")}
          </Txt>
        </View>
        <View style={{ flex: 1 }} />
        <LocaleToggle />
        <Bell />
      </View>
      <Txt variant="title" style={s.title}>
        {title}
      </Txt>
    </>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: layout.gutter, height: 60 },
  tag: { backgroundColor: colors.secondaryFixed, borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: spacing.xxs },
  title: { paddingHorizontal: layout.gutter, paddingTop: spacing.xs, paddingBottom: spacing.sm },
});
