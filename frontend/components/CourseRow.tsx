import { Image, StyleSheet, View } from "react-native";
import { ProgressBar, Row, Txt } from "./ui";
import { useI18n } from "@/lib/i18n";
import { colors, radius, spacing } from "@/lib/theme";
import type { Course } from "@/lib/api/types";

/** A recorded course: its art, title, and how far along the learner is. */
export function CourseRow({ course: c }: { course: Course }) {
  const { t, fill } = useI18n();
  return (
    <Row
      to={`/course/${c.id}`}
      lead={<View style={s.art}><Image source={c.cover ? { uri: c.cover } : require("../assets/ndop.png")} style={s.fill} resizeMode={c.cover ? "cover" : "repeat"} /></View>}
      title={c.title}
      meta={
        <View style={{ gap: spacing.xs }}>
          <Txt variant="label" muted numberOfLines={1}>
            {c.teacher} · {c.level}
          </Txt>
          {c.enrolled ? (
            <View style={s.progress}>
              <View style={{ width: 96 }}>
                <ProgressBar value={c.lessons ? c.completed / c.lessons : 0} />
              </View>
              <Txt variant="label" muted>
                {fill(t("lessons", "lessonsOf"), { done: c.completed, total: c.lessons })}
              </Txt>
            </View>
          ) : (
            <Txt variant="label" muted>
              {c.lessons} {t("lessons", "lessonsLabel")} · {c.minutes} {t("lessons", "perLesson")}
            </Txt>
          )}
        </View>
      }
      trailing={<View />}
    />
  );
}

const s = StyleSheet.create({
  fill: { width: "100%", height: "100%" },
  art: { width: 96, height: 56, borderRadius: radius.sm, overflow: "hidden", backgroundColor: colors.primary },
  progress: { flexDirection: "row", alignItems: "center", gap: spacing.md },
});
