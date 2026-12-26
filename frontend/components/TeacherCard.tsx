import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { Avatar, Button, Card, Chip, Icon, Rating, Txt } from "./ui";
import { useI18n } from "@/lib/i18n";
import { colors, radius, spacing } from "@/lib/theme";
import type { Teacher } from "@/lib/api/types";

export default function TeacherCard({ teacher }: { teacher: Teacher }) {
  const router = useRouter();
  const { t } = useI18n();

  return (
    <Card style={s.card}>
      <View style={s.sampleStrip}>
        <View style={s.play}>
          <Icon name="play-arrow" size={18} color={colors.onPrimary} />
        </View>
        <Icon name={teacher.sampleIcon} size={15} color={colors.onSurfaceVariant} />
        <Txt variant="micro" color={colors.onSurfaceVariant}>
          {teacher.sampleLabel}
        </Txt>
        <View style={{ marginLeft: "auto" }}>
          <Chip label={teacher.badge} tone="tertiary" />
        </View>
      </View>

      <View style={s.identity}>
        <Avatar name={teacher.name} uri={teacher.avatar} size={52} />
        <View style={{ flex: 1, gap: spacing.xxs }}>
          <View style={s.nameRow}>
            <Txt variant="subheading" numberOfLines={1}>
              {teacher.name}
            </Txt>
            <Icon name="verified" size={15} color={colors.primary} />
          </View>
          <Txt variant="label" color={colors.onSurfaceVariant} numberOfLines={2}>
            {teacher.headline} • {teacher.city}
          </Txt>
          <Rating value={teacher.rating} count={teacher.reviews} />
        </View>
      </View>

      <View style={s.skills}>
        {teacher.skills.map((sk) => (
          <View key={sk.label} style={s.skill}>
            <Txt variant="micro">{sk.label}</Txt>
            <Txt variant="caption" color={colors.onSurfaceVariant}>
              {sk.level}
            </Txt>
          </View>
        ))}
      </View>

      <View style={s.availability}>
        <Icon name={teacher.availability.icon} size={16} color={colors.tertiary} />
        <Txt variant="label" color={colors.onSurfaceVariant}>
          {teacher.availability.label}
        </Txt>
        <Txt variant="label" style={{ fontWeight: "700" }}>
          {teacher.availability.value}
        </Txt>
        {teacher.availability.note ? (
          <Txt variant="caption" color={colors.onSurfaceVariant}>
            {teacher.availability.note}
          </Txt>
        ) : null}
      </View>

      {/* No price here, by design. Per _ARCHITECTURE_PLAN.md section 6 the app
          must not display pricing, checkout or subscription upgrades anywhere:
          showing a rate would pull the iOS build into Apple's in-app purchase
          rules. Packages are bought on the web and spent here as Pass credits. */}
      {teacher.trial ? (
        <View style={s.priceBlock}>
          <Txt variant="caption" color={colors.onSurfaceVariant}>
            {t("common", "perLesson")} · {teacher.trial}
          </Txt>
        </View>
      ) : null}

      <View style={s.actions}>
        <Button
          variant="outlined"
          label={t("discover", "viewProfile")}
          icon="person"
          style={{ flex: 1 }}
          onPress={() => router.push(`/teacher/${teacher.id}`)}
        />
        <Button
          label={t("discover", "book")}
          icon="calendar-today"
          style={{ flex: 1 }}
          onPress={() => router.push(`/book/${teacher.id}`)}
        />
      </View>
    </Card>
  );
}

const s = StyleSheet.create({
  card: { gap: spacing.md },
  sampleStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surfaceContainer,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
  },
  play: {
    width: 26,
    height: 26,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  identity: { flexDirection: "row", gap: spacing.md, alignItems: "flex-start" },
  nameRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  skills: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  skill: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.surfaceContainerHigh,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  availability: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.xs,
    backgroundColor: colors.tertiaryFixed,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  priceBlock: { gap: spacing.xxs },
  actions: { flexDirection: "row", gap: spacing.sm },
});
