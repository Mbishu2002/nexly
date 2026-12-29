import { Pressable, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { Avatar, Chevron, Rating, Txt } from "./ui";
import { useI18n } from "@/lib/i18n";
import { colors, layout, radius, spacing } from "@/lib/theme";
import type { Teacher } from "@/lib/api/types";

/** A teacher in the Discover directory. The whole row opens the teacher's
 *  page, where the learner can book or message.
 *
 *  No price here, by design: per _ARCHITECTURE_PLAN.md section 6 the app
 *  never shows pricing or checkout, which would pull the iOS build into
 *  Apple's in-app purchase rules. */
export default function TeacherCard({ teacher }: { teacher: Teacher }) {
  const router = useRouter();
  const { t } = useI18n();
  const next = teacher.availability;
  return (
    <Pressable onPress={() => router.push(`/teacher/${teacher.id}`)} accessibilityRole="link" style={({ pressed }) => [s.row, pressed && { backgroundColor: colors.surfaceContainerLow }]}>
      <Avatar name={teacher.name} uri={teacher.avatar} size={layout.lead} />
      <View style={{ flex: 1, gap: spacing.xxs }}>
        <Txt variant="subheading" numberOfLines={1}>
          {teacher.name}
        </Txt>
        <Txt variant="label" muted numberOfLines={1}>
          {teacher.headline}
        </Txt>
        <View style={s.facts}>
          {teacher.reviews ? (
            <Rating value={teacher.rating} count={teacher.reviews} />
          ) : (
            <Txt variant="label" muted>
              {t("discover", "newTeacher")}
            </Txt>
          )}
          <Txt variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>
            {teacher.skills.map((sk) => sk.label).join(", ")}
          </Txt>
        </View>
        {next.value ? (
          <Txt variant="label" color={colors.tertiary}>
            {next.label}{" "}
            <Txt variant="label" bold color={colors.tertiary}>
              {next.value}
            </Txt>
          </Txt>
        ) : (
          <Txt variant="label" muted>
            {next.label}
          </Txt>
        )}
      </View>
      <Chevron />
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.lg, paddingVertical: layout.rowY, paddingHorizontal: spacing.md, marginHorizontal: -spacing.md, borderRadius: radius.md },
  facts: { flexDirection: "row", alignItems: "center", gap: spacing.md },
});
