import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Avatar, Button, Card, Chip, Icon, SectionHeader, Txt } from "@/components/ui";
import { Loader } from "@/components/Screen";
import { api, useQuery } from "@/hooks/useApi";
import { dayParts, monthLabel, shortDate, zoneLabel } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { colors, radius, spacing, layout, border } from "@/lib/theme";

export default function Booking() {
  // `move` is set when moving an existing lesson instead of booking a new one.
  const { id, move: moving } = useLocalSearchParams<{ id: string; move?: string }>();
  const router = useRouter();
  const { t, locale, fill } = useI18n();
  const student = useQuery((o) => api.getStudent(o));
  const credits = student.data?.passCredits;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const teacherQuery = useQuery((o) => api.getTeacher(id, o), [id]);
  const daysQuery = useQuery((o) => api.getAvailability(id, o), [id]);
  const typesQuery = useQuery((o) => api.listLessonTypes(o));

  const [type, setType] = useState("trial");
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);

  const days = daysQuery.data ?? [];
  const activeDay = days.find((d) => d.date === (day ?? days[0]?.date));
  const activeType = typesQuery.data?.find((x) => x.id === type);

  if (confirmed && activeDay) {
    return (
      <SafeAreaView style={s.root} edges={["top", "bottom"]}>
        <View style={s.center}>
          <View style={s.successIcon}>
            <Icon name="check" size={40} color={colors.onPrimary} />
          </View>
          <Txt variant="title" style={{ textAlign: "center" }}>
            {t("booking", moving ? "movedTitle" : "doneTitle")}
          </Txt>
          <Txt variant="body" color={colors.onSurfaceVariant} style={{ textAlign: "center" }}>
            {moving || !activeType ? "" : `${activeType.label} · `}
            {teacherQuery.data?.name}
            {"\n"}
            {shortDate(activeDay.date, locale)} · {slot} ({zoneLabel(activeDay.tz)})
          </Txt>
          <Txt variant="label" color={colors.onSurfaceVariant} style={{ textAlign: "center" }}>
            {t("booking", "doneReminder")}
          </Txt>
          <View style={{ gap: spacing.md, alignSelf: "stretch", marginTop: spacing.sm }}>
            <Button
              full
              label={t("booking", "seeLessons")}
              icon="calendar-month"
              onPress={() => router.replace("/lessons")}
            />
            <Button
              full
              variant="text"
              label={t("booking", "backToDiscover")}
              onPress={() => router.replace("/discover")}
            />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.root} edges={["top"]}>
      <View style={s.appbar}>
        <Pressable hitSlop={8} onPress={() => router.back()}>
          <Icon name="close" size={22} />
        </Pressable>
        <Txt variant="heading">{t("booking", moving ? "moveTitle" : "title")}</Txt>
      </View>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <Loader query={teacherQuery}>
          {(teacher) =>
            teacher ? (
              <Card style={s.teacher}>
                <Avatar name={teacher.name} uri={teacher.avatar} size={46} />
                <View style={{ flex: 1 }}>
                  <Txt variant="subheading" numberOfLines={1}>
                    {teacher.name}
                  </Txt>
                  <Txt variant="caption" color={colors.onSurfaceVariant}>
                    {teacher.city}
                  </Txt>
                </View>
                {teacher.trial ? <Chip label={teacher.trial} tone="secondary" icon="bolt" /> : null}
              </Card>
            ) : (
              <Txt variant="label" color={colors.onSurfaceVariant}>
                {t("teacher", "notFound")}
              </Txt>
            )
          }
        </Loader>

        {moving ? null : <View>
          <SectionHeader title={t("booking", "lessonType")} />
          <Loader query={typesQuery}>
            {(types) => (
              <View style={{ gap: spacing.sm }}>
                {types.map((lt) => {
                  const on = type === lt.id;
                  return (
                    <Pressable
                      key={lt.id}
                      onPress={() => setType(lt.id)}
                      style={({ pressed }) => [s.type, on && s.typeOn, pressed && { opacity: 0.8 }]}
                    >
                      <View style={[s.radio, on && s.radioOn]}>
                        {on ? <View style={s.radioDot} /> : null}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Txt variant="body" style={{ fontWeight: on ? "700" : "500" }}>
                          {lt.label}
                        </Txt>
                        <Txt variant="caption" color={colors.onSurfaceVariant}>
                          {lt.note}
                        </Txt>
                      </View>
                      <Chip label={`${lt.duration} min`} tone="neutral" />
                    </Pressable>
                  );
                })}
              </View>
            )}
          </Loader>
        </View>}

        <View>
          <SectionHeader title={t("booking", "pickSlot")} trailing={monthLabel((daysQuery.data ?? []).map((d) => d.date), locale)} />
          <Loader query={daysQuery}>
            {(list) => (
              <>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={s.days}
                >
                  {list.map((d) => {
                    const on = (day ?? list[0]?.date) === d.date;
                    return (
                      <Pressable
                        key={d.date}
                        onPress={() => {
                          setDay(d.date);
                          setSlot(null);
                        }}
                        style={[s.day, on && s.dayOn]}
                      >
                        <Txt variant="micro" color={on ? colors.onPrimary : colors.onSurfaceVariant}>
                          {dayParts(d.date, locale).weekday}
                        </Txt>
                        <Txt variant="heading" color={on ? colors.onPrimary : colors.onSurface}>
                          {dayParts(d.date, locale).day}
                        </Txt>
                        <View
                          style={[s.dot, { backgroundColor: on ? colors.onPrimary : colors.tertiary }]}
                        />
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <View style={s.slots}>
                  {(activeDay?.slots ?? []).map((x) => {
                    const on = slot === x;
                    return (
                      <Pressable
                        key={x}
                        onPress={() => setSlot(x)}
                        style={({ pressed }) => [s.slot, on && s.slotOn, pressed && { opacity: 0.8 }]}
                      >
                        <Txt variant="label" color={on ? colors.onPrimary : colors.onSurface}>
                          {x}
                        </Txt>
                      </Pressable>
                    );
                  })}
                </View>
                <Txt
                  variant="caption"
                  color={colors.onSurfaceVariant}
                  style={{ marginTop: spacing.sm }}
                >
                  {activeDay ? fill(t("booking", "tzNote"), { tz: zoneLabel(activeDay.tz) }) : t("booking", "noSlots")}
                </Txt>
              </>
            )}
          </Loader>
        </View>

        {/* No price or checkout here — per _ARCHITECTURE_PLAN.md §3 the app books
            against Pass credits and leaves payment to the web experience. */}
        <Card style={s.passNote}>
          <View style={s.passRow}>
            <Icon name="confirmation-number" size={19} color={colors.tertiary} />
            <Txt variant="subheading">{t("booking", "passTitle")}</Txt>
          </View>
          <Txt
            variant="caption"
            color={colors.onSurfaceVariant}
           
          >
            {moving ? t("booking", "moveBody") : credits === undefined ? "" : fill(t("booking", "passBody"), { n: String(credits) })}
          </Txt>
        </Card>
      </ScrollView>

      <SafeAreaView edges={["bottom"]} style={s.footer}>
        <View style={s.footerInner}>
          {error ? <Txt variant="label" color={colors.error} style={{ marginBottom: spacing.sm }}>{error}</Txt> : null}
          <Button
            full
            label={
              slot && activeDay
                ? `${t("booking", "confirm")} ${shortDate(activeDay.date, locale)} · ${slot}`
                : t("booking", "ctaEmpty")
            }
            icon={slot ? "check" : undefined}
            disabled={!slot || busy || (!moving && credits === 0)}
            onPress={async () => {
              if (!slot || !activeDay) return;
              setBusy(true);
              setError(null);
              try {
                const to = { date: activeDay.date, slot, tz: activeDay.tz };
                if (moving) await api.moveLesson({ lessonId: moving, ...to });
                else await api.createBooking({ teacherId: id, type, ...to });
                setConfirmed(true);
              } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
              } finally {
                setBusy(false);
              }
            }}
          />
        </View>
      </SafeAreaView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  appbar: { flexDirection: "row", alignItems: "center", gap: spacing.lg, paddingHorizontal: layout.gutter, height: layout.appBarHeight },
  scroll: { padding: layout.gutter, paddingBottom: layout.footerClearance, gap: layout.section },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md, padding: spacing.xl },
  successIcon: {
    width: 76,
    height: 76,
    borderRadius: radius.pill,
    backgroundColor: colors.tertiary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.sm,
  },

  teacher: { flexDirection: "row", alignItems: "center", gap: spacing.md },

  type: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: border.hairline,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surfaceContainerLow,
  },
  typeOn: { borderColor: colors.primary, backgroundColor: colors.primaryFixed },
  radio: {
    width: 20,
    height: 20,
    borderRadius: radius.pill,
    borderWidth: border.strong,
    borderColor: colors.outline,
    alignItems: "center",
    justifyContent: "center",
  },
  radioOn: { borderColor: colors.primary },
  radioDot: { width: 10, height: 10, borderRadius: radius.pill, backgroundColor: colors.primary },

  days: { gap: spacing.sm, paddingBottom: spacing.xs },
  day: {
    width: 58,
    alignItems: "center",
    gap: spacing.xs,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: border.hairline,
    borderColor: colors.outlineVariant,
  },
  dayOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  dot: { width: 5, height: 5, borderRadius: radius.pill },

  slots: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.lg },
  slot: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
    borderWidth: border.hairline,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surfaceContainerLow,
  },
  slotOn: { backgroundColor: colors.primary, borderColor: colors.primary },

  passNote: { gap: spacing.sm, backgroundColor: colors.tertiaryFixed, borderColor: colors.tertiaryFixedDim },
  passRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },

  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.surface,
    borderTopWidth: border.hairline,
    borderTopColor: colors.outlineVariant,
  },
  footerInner: { paddingHorizontal: layout.gutter, paddingTop: spacing.md },
});
