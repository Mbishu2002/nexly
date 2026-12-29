import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AppBar } from "@/components/AppBar";
import { Body, Footer, Loader, Page } from "@/components/Screen";
import { Avatar, Button, Choice, DayTile, ErrorNote, Row, Section, SlotPill, Success, Txt } from "@/components/ui";
import { api, useQuery } from "@/hooks/useApi";
import { monthLabel, shortDate, zoneLabel } from "@/lib/dates";
import { errorText } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { layout, spacing } from "@/lib/theme";

/* Booking spends one Pass credit. There is no price or checkout here: per
 * _ARCHITECTURE_PLAN.md section 3 the app only books against credits. */
export default function Book() {
  // `move` is set when moving an existing lesson instead of booking a new one.
  const params = useLocalSearchParams<{ id: string; move?: string; date?: string; slot?: string }>();
  const { id, move: moving } = params;
  const router = useRouter();
  const { t, locale, fill } = useI18n();
  const student = useQuery((o) => api.getStudent(o));
  const credits = student.data?.passCredits;
  const broke = !moving && credits === 0;
  const teacherQuery = useQuery((o) => api.getTeacher(id, o), [id]);
  const daysQuery = useQuery((o) => api.getAvailability(id, o), [id]);
  const typesQuery = useQuery((o) => api.listLessonTypes(o));

  const [type, setType] = useState("trial");
  const [day, setDay] = useState<string | null>(params.date ?? null);
  const [picked, setSlot] = useState<string | null>(params.slot ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);

  const days = daysQuery.data ?? [];
  const activeDay = days.find((d) => d.date === day) ?? days[0];
  const activeType = typesQuery.data?.find((x) => x.id === type);
  // A time from the previous page may have been taken since.
  const slot = picked && activeDay?.slots.includes(picked) ? picked : null;
  const when = activeDay && slot ? `${shortDate(activeDay.date, locale)}, ${slot}` : null;

  const confirm = async () => {
    if (!slot || !activeDay) return;
    setBusy(true);
    setError(null);
    try {
      const to = { date: activeDay.date, slot, tz: activeDay.tz };
      if (moving) await api.moveLesson({ lessonId: moving, ...to });
      else await api.createBooking({ teacherId: id, type, ...to });
      setConfirmed(true);
    } catch (e) {
      setError(errorText(e, locale));
      daysQuery.refetch();
    } finally {
      setBusy(false);
    }
  };

  if (confirmed && activeDay) {
    const about = [moving ? null : activeType?.label, teacherQuery.data?.name].filter(Boolean).join(" · ");
    return (
      <Success
        icon="check"
        title={t("booking", moving ? "movedTitle" : "doneTitle")}
        body={`${about}\n${shortDate(activeDay.date, locale)}, ${picked} (${zoneLabel(activeDay.tz)})\n\n${t("booking", "doneReminder")}`}
      >
        <Button label={t("booking", "seeLessons")} onPress={() => router.dismissTo("/lessons")} />
        <Button variant="text" label={t("booking", "backToDiscover")} onPress={() => router.dismissTo("/discover")} />
      </Success>
    );
  }

  const cost = moving
    ? t("booking", "moveBody")
    : broke
      ? t("booking", "noCredit")
      : credits === undefined
        ? t("booking", "oneCredit")
        : `${t("booking", "oneCredit")}. ${fill(t("booking", "balance"), { n: credits })}`;

  return (
    <Page>
      <AppBar close title={t("booking", moving ? "moveTitle" : "title")} fallback={`/teacher/${id}`} />
      <Body>
        <Loader query={teacherQuery} skeleton="text">
          {(teacher) =>
            teacher ? (
              <Row lead={<Avatar name={teacher.name} uri={teacher.avatar} size={layout.lead} />} title={teacher.name} meta={teacher.headline} />
            ) : (
              <Txt variant="label" muted>
                {t("teacher", "notFound")}
              </Txt>
            )
          }
        </Loader>

        {moving ? null : (
          <Section title={t("booking", "lessonType")}>
            <Loader query={typesQuery}>
              {(types) => (
                <View accessibilityRole="radiogroup">
                  {types.map((lt) => (
                    <Choice key={lt.id} title={lt.label} meta={lt.note} selected={type === lt.id} onPress={() => setType(lt.id)} trailing={<Txt variant="label">{lt.duration} min</Txt>} />
                  ))}
                </View>
              )}
            </Loader>
          </Section>
        )}

        <Section
          title={t("booking", "pickSlot")}
          action={
            <Txt variant="label" muted>
              {monthLabel(days.map((d) => d.date), locale)}
            </Txt>
          }
        >
          <Loader query={daysQuery} skeleton="days">
            {(list) =>
              list.length === 0 ? (
                <Txt variant="label" muted>
                  {t("booking", "noSlots")}
                </Txt>
              ) : (
                <View style={{ gap: spacing.lg }}>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.bleed} contentContainerStyle={s.days}>
                    {list.map((d) => (
                      <DayTile
                        key={d.date}
                        iso={d.date}
                        selected={activeDay?.date === d.date}
                        onPress={() => {
                          setDay(d.date);
                          setSlot(null);
                        }}
                      />
                    ))}
                  </ScrollView>
                  <View style={s.slots} accessibilityRole="radiogroup">
                    {(activeDay?.slots ?? []).map((x) => (
                      <SlotPill key={x} label={x} selected={slot === x} onPress={() => setSlot(x)} />
                    ))}
                  </View>
                  <Txt variant="label" muted>
                    {fill(t("booking", "tzNote"), { tz: zoneLabel(list[0]!.tz) })}
                  </Txt>
                </View>
              )
            }
          </Loader>
        </Section>

        <Section title={t("booking", "summary")}>
          <View style={{ gap: spacing.xs }}>
            {activeType && !moving ? (
              <Txt>
                {activeType.label} · {activeType.duration} min
              </Txt>
            ) : null}
            <Txt bold={Boolean(when)} muted={!when}>
              {when ?? t("booking", "ctaEmpty")}
            </Txt>
            <Txt variant="label" muted>
              {cost}
            </Txt>
          </View>
        </Section>
      </Body>
      <Footer>
        {error ? <ErrorNote>{error}</ErrorNote> : null}
        {broke ? (
          <Txt variant="label" muted center>
            {t("booking", "noCredit")}
          </Txt>
        ) : when ? (
          <Txt variant="label" center>
            {when}
          </Txt>
        ) : null}
        <Button full busy={busy} disabled={!slot || broke} label={slot ? t("booking", moving ? "confirmMove" : "confirmCta") : t("booking", "ctaEmpty")} onPress={confirm} />
      </Footer>
    </Page>
  );
}

const s = StyleSheet.create({
  bleed: { marginHorizontal: -layout.gutter },
  days: { gap: spacing.xs, paddingHorizontal: layout.gutter },
  slots: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
});
