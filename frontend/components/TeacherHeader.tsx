import { Pressable, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { Icon, Txt } from "./ui";
import { LocaleToggle } from "./Screen";
import Logo from "./Logo";
import { colors, radius } from "@/lib/theme";

/** Shared "Nexly · Teacher" app bar used across the teacher-side tabs.
 *  `title`, when given, is the page's one title, set large under the bar
 *  like the learner tabs. Pages with their own heading (Schedule's
 *  greeting, Earnings) leave it out. */
export default function TeacherHeader({ title }: { title?: string }) {
  const router = useRouter();
  return (
    <>
    <View style={s.bar}>
      <View style={s.brand}>
        <Logo size={22} />
        <Txt variant="subheading">Nexly</Txt>
        <View style={s.pill}>
          <Txt variant="micro" color={colors.onSecondaryFixed}>
            Teacher
          </Txt>
        </View>
      </View>
      <View style={{ flex: 1 }} />
      <View style={s.right}>
        <LocaleToggle />
        <Pressable hitSlop={8} onPress={() => router.push("/settings/notifications")}>
          <Icon name="notifications" size={21} color={colors.onSurfaceVariant} />
        </Pressable>
      </View>
    </View>
    {title ? (
      <Txt variant="title" style={s.title}>
        {title}
      </Txt>
    ) : null}
    </>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, height: 52 },
  brand: { flexDirection: "row", alignItems: "center", gap: 8 },
  pill: {
    backgroundColor: colors.secondaryFixed,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  title: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 4 },
  right: { flexDirection: "row", alignItems: "center", gap: 12 },
});
