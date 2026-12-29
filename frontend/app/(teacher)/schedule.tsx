import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import type { Href } from "expo-router";
import { MoreMenu, type MenuItem } from "@/components/MoreMenu";
import { Body, Loader, Page } from "@/components/Screen";
import TeacherHeader from "@/components/TeacherHeader";
import { Avatar, Button, Chevron, Chip, ConfirmDialog, DateBadge, DayTile, ErrorNote, IconButton, Row, Section, Select, Status, SwitchRow, Txt } from "@/components/ui";
import { api, useMutation, useQuery } from "@/hooks/useApi";
import { addDays, fullDate, monthLabel, shortDate, untilLabel } from "@/lib/dates";
import { errorText } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { colors, layout, spacing } from "@/lib/theme";
import type { NextSession, Slot } from "@/lib/api/types";

/** Hourly starts offered in the slot editor (50-minute lessons). */
const TIMES = Array.from({ length: 16 }, (_, i) => `${String(6 + i).padStart(2, "0")}:00`);
const REPEATS = [0, 3, 7, 11];

export default function Schedule() {
  const { t, fill, locale } = useI18n();
  // Any date in the week shown; empty for this week.
  const [week, setWeek] = useState("");
  const [picked, setPicked] = useState("");
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<Slot | null>(null);

  const next = useQuery((o) => api.getNextSession(o));
  const days = useQuery((o) => api.getWeek(week, o), [week], { keep: true });
  // The picked day, else today, else the first day of the week shown.
  const shown = days.data ?? [];
  const today = shown.find((d) => d.today)?.date;
  const day = shown.some((d) => d.date === picked) ? picked : (today ?? shown[0]?.date ?? "");
  const loaded = useQuery((o) => (day ? api.listSlots(day, o) : Promise.resolve([])), [day], { keep: true });
  useEffect(() => setSlots(null), [loaded.data]);

  const cancel = useMutation(api.teacherCancelLesson);
  const act = async (change: () => Promise<Slot[]>) => {
    setError(null);
    try {
      setSlots(await change());
      days.refetch();
    } catch (e) {
      setError(errorText(e, locale));
    }
  };
  const move = (by: number) => {
    if (!shown.length) return;
    setWeek(addDays(shown[0].date, by * 7));
    setPicked("");
  };

  return (
    <Page>
      <TeacherHeader title={t("tabs", "planning")} />
      <Body>
        <Loader query={next} skeleton="text">
          {(n) => <Next session={n} />}
        </Loader>
        <Requests
          onAnswered={() => {
            loaded.refetch();
            days.refetch();
            next.refetch();
          }}
        />

        <View style={{ gap: spacing.sm }}>
          <View style={s.month}>
            <Txt variant="heading" style={{ flex: 1 }}>
              {shown.length ? monthLabel(shown.map((d) => d.date), locale) : ""}
            </Txt>
            {week && !today ? <Button variant="text" label={t("teacherSchedule", "today")} onPress={() => setWeek("")} /> : null}
            <IconButton name="chevron-left" color={colors.onSurfaceVariant} label={t("teacherSchedule", "prevWeek")} onPress={() => move(-1)} />
            <IconButton name="chevron-right" color={colors.onSurfaceVariant} label={t("teacherSchedule", "nextWeek")} onPress={() => move(1)} style={{ marginRight: -11 }} />
          </View>
          <Loader query={days} skeleton="days">
            {(list) => (
              <View style={s.week}>
                {list.map((d) => (
                  <DayTile key={d.date} iso={d.date} selected={day === d.date} onPress={() => setPicked(d.date)} dot={d.lessons ? "busy" : d.open ? "open" : "none"} style={s.weekDay} />
                ))}
              </View>
            )}
          </Loader>
        </View>

        <Section title={day ? fullDate(day, locale) : ""}>
          {error ? <ErrorNote>{error}</ErrorNote> : null}
          <Loader query={loaded}>
            {(fetched) => {
              const list = slots ?? fetched;
              return list.length ? (
                <View>
                  {list.map((x) => (
                    <SlotRow key={x.id} slot={x} act={act} onCancel={() => setCancelling(x)} />
                  ))}
                </View>
              ) : (
                <Txt muted>{t("teacherSchedule", "noSlots")}</Txt>
              );
            }}
          </Loader>
          {day && (!today || day >= today) && loaded.data ? (
            <OpenTimes
              key={day}
              day={day}
              taken={(slots ?? loaded.data).map((x) => x.start)}
              onSaved={(list) => {
                setSlots(list);
                days.refetch();
              }}
            />
          ) : null}
        </Section>

        <Groups />
        <AutoAccept />
      </Body>

      <ConfirmDialog
        open={cancelling !== null}
        title={t("teacherSchedule", "cancelTitle")}
        body={fill(t("teacherSchedule", "cancelBody"), { name: cancelling?.student ?? "" })}
        confirm={t("teacherSchedule", "cancelYes")}
        keep={t("teacherSchedule", "cancelKeep")}
        busy={cancel.pending}
        error={cancel.error ? errorText(cancel.error, locale) : null}
        onClose={() => setCancelling(null)}
        onConfirm={async () => {
          const list = await cancel.run(cancelling!.lessonId!);
          if (!list) return;
          setSlots(list);
          setCancelling(null);
          days.refetch();
          next.refetch();
        }}
      />
    </Page>
  );
}

function SlotRow({ slot: x, act, onCancel }: { slot: Slot; act: (change: () => Promise<Slot[]>) => Promise<void>; onCancel: () => void }) {
  const { t, locale } = useI18n();
  const free = x.state === "open" || x.state === "blocked";
  const to: Href | undefined = x.group ? (x.lessonId ? `/group/${x.lessonId}` : undefined) : x.studentId ? `/student/${x.studentId}` : undefined;
  const title = x.group ? x.title : (x.student ?? x.statusLabel);
  const meta = x.group ? x.seats && `${t("lessons", "group")} · ${x.seats}` : x.student ? x.title : null;
  const items: MenuItem[] =
    !x.group && x.lessonId && (x.state === "booked" || x.state === "next")
      ? [
          { icon: "attach-file", label: t("teacherLibrary", "pickTitle"), to: `/teacher-library?lessonId=${x.lessonId}` },
          { icon: "event-busy", label: t("teacherSchedule", "cancelLesson"), danger: true, onPress: onCancel },
        ]
      : [];
  return (
    <View>
      <View style={s.slot}>
        <View style={{ flex: 1 }}>
          <Row
            to={to}
            lead={
              <View style={{ width: 48 }}>
                <Txt variant="subheading" color={free ? colors.onSurfaceVariant : undefined}>
                  {x.start}
                </Txt>
                <Txt variant="label" muted>
                  {x.end}
                </Txt>
              </View>
            }
            title={free ? <Txt muted>{title}</Txt> : title}
            meta={
              meta || x.state === "next" || x.state === "pending" ? (
                <>
                  {meta ? (
                    <Txt variant="label" muted>
                      {meta}
                    </Txt>
                  ) : null}
                  {x.state === "next" ? <Status label={x.statusLabel} /> : x.state === "pending" ? <Status tone="soon" label={x.statusLabel} /> : null}
                </>
              ) : undefined
            }
            trailing={<View />}
          />
        </View>
        {x.state === "open" ? (
          <Button variant="text" tone="quiet" style={{ alignSelf: "center" }} label={t("teacherSchedule", "removeSlot")} onPress={() => act(() => api.deleteSlot(x.id, { locale }))} />
        ) : x.state === "blocked" ? (
          <Button variant="text" style={{ alignSelf: "center" }} label={t("teacherSchedule", "unblockSlot")} onPress={() => act(() => api.unblockSlot(x.id, { locale }))} />
        ) : null}
        <MoreMenu title={title} items={items} />
      </View>
      {x.state === "pending" && x.lessonId ? (
        <Answer
          style={{ marginLeft: 48 + spacing.lg }}
          onDecline={() => act(() => api.declineLesson(x.lessonId!, { locale }))}
          onAccept={() => act(() => api.acceptLesson(x.lessonId!, { locale }))}
        />
      ) : null}
    </View>
  );
}

function Answer({ onAccept, onDecline, busy, disabled, style }: { onAccept: () => void; onDecline: () => void; busy?: boolean; disabled?: boolean; style?: { marginLeft: number } }) {
  const { t } = useI18n();
  return (
    <View style={[s.answer, style]}>
      <Button variant="text" busy={busy} disabled={disabled} label={t("teacherSchedule", "accept")} onPress={onAccept} />
      <Button variant="text" tone="quiet" disabled={disabled || busy} label={t("teacherSchedule", "decline")} onPress={onDecline} />
    </View>
  );
}

/** Bookings waiting for a yes or no, on any day. Nothing shows without one. */
function Requests({ onAnswered }: { onAnswered: () => void }) {
  const { t, locale } = useI18n();
  const query = useQuery((o) => api.listRequests(o));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!query.data?.length) return null;

  const answer = async (id: string, accept: boolean) => {
    setBusy(id);
    setError(null);
    try {
      await (accept ? api.acceptLesson(id, { locale }) : api.declineLesson(id, { locale }));
      query.refetch();
      onAnswered();
    } catch (e) {
      setError(errorText(e, locale));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Section title={t("teacherSchedule", "requestsTitle")}>
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      {query.data.map((r) => (
        <View key={r.id}>
          <Row to={`/student/${r.studentId}`} lead={<DateBadge iso={r.day} />} title={r.student} meta={`${shortDate(r.day, locale)}, ${r.clock} · ${r.topic}`} trailing={<Chevron />} />
          <Answer
            style={{ marginLeft: layout.lead + spacing.lg }}
            busy={busy === r.id}
            disabled={busy !== null && busy !== r.id}
            onAccept={() => answer(r.id, true)}
            onDecline={() => answer(r.id, false)}
          />
        </View>
      ))}
    </Section>
  );
}

function OpenTimes({ day, taken, onSaved }: { day: string; taken: string[]; onSaved: (list: Slot[]) => void }) {
  const { t, fill, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const [times, setTimes] = useState<string[]>([]);
  const [repeat, setRepeat] = useState(0);
  const save = useMutation(api.addSlots);
  if (!open) return <Button variant="text" label={t("teacherSchedule", "addSlots")} onPress={() => setOpen(true)} />;
  return (
    <View style={{ gap: spacing.lg, marginTop: spacing.md }}>
      <Txt variant="subheading">{t("teacherSchedule", "pickTimes")}</Txt>
      <View style={s.chips}>
        {TIMES.filter((x) => !taken.includes(x)).map((x) => (
          <Chip key={x} label={x} selected={times.includes(x)} onPress={() => setTimes((p) => (p.includes(x) ? p.filter((y) => y !== x) : [...p, x]))} />
        ))}
      </View>
      <Select
        label={t("teacherSchedule", "repeat")}
        value={repeat}
        options={REPEATS.map((n) => ({ value: n, label: n ? fill(t("teacherSchedule", "repeatWeeks"), { n: n + 1 }) : t("teacherSchedule", "repeatNone") }))}
        onChange={setRepeat}
      />
      {save.error ? <ErrorNote>{errorText(save.error, locale)}</ErrorNote> : null}
      <View style={s.answer}>
        <Button
          busy={save.pending}
          disabled={!times.length}
          label={t("teacherSchedule", "saveSlots")}
          onPress={async () => {
            const list = await save.run({ day, times: [...times].sort(), repeatWeeks: repeat });
            if (!list) return;
            setTimes([]);
            setOpen(false);
            onSaved(list);
          }}
        />
        <Button variant="text" tone="quiet" label={t("common", "cancel")} onPress={() => setOpen(false)} />
      </View>
    </View>
  );
}

function Next({ session: n }: { session: NextSession | null }) {
  const { t, locale } = useI18n();
  if (!n) return <Txt muted>{t("teacherSchedule", "noNext")}</Txt>;
  const who = n.student || n.topic;
  return (
    <View style={{ gap: spacing.sm }}>
      <Row
        to={n.kind === "single" ? `/student/${n.studentId}` : `/group/${n.id}`}
        lead={<Avatar name={who} size={72} />}
        title={<Txt variant="heading">{who}</Txt>}
        meta={
          <>
            <Txt>
              <Txt bold>{n.at}</Txt> · {n.inMinutes === 0 ? t("teacherSchedule", "now") : `${t("teacherSchedule", "inMinutes")} ${untilLabel(n.inMinutes, locale)}`}
            </Txt>
            {n.student ? (
              <Txt variant="label" muted>
                {n.topic}
              </Txt>
            ) : null}
          </>
        }
        trailing={<View />}
      />
      {n.joinable ? (
        <Button icon="videocam" label={t("teacherSchedule", "openRoom")} to={`/classroom/${n.id}`} style={{ alignSelf: "flex-start" }} />
      ) : (
        <Txt variant="label" muted>
          {t("lessonDetail", "notYet")}
        </Txt>
      )}
    </View>
  );
}

function Groups() {
  const { t, locale } = useI18n();
  const query = useQuery((o) => api.listOwnGroups(o));
  return (
    <Section title={t("groups", "title")} action={<Button variant="text" label={t("groups", "new")} to="/group/new" />}>
      <Loader query={query}>
        {(list) =>
          list.length ? (
            <View>
              {list.map((g) => (
                <Row key={g.id} to={`/group/${g.id}`} title={g.topic} meta={`${shortDate(g.date, locale)}, ${g.time} · ${g.booked}/${g.capacity}`} />
              ))}
            </View>
          ) : (
            <Txt variant="label" muted>
              {t("groups", "noneOwn")}
            </Txt>
          )
        }
      </Loader>
    </Section>
  );
}

function AutoAccept() {
  const { t, locale } = useI18n();
  const profile = useQuery((o) => api.getTeacherProfile(o));
  const [on, setOn] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!profile.data) return null;
  return (
    <View>
      <SwitchRow
        title={t("teacherSchedule", "autoAccept")}
        hint={t("teacherSchedule", "autoAcceptHint")}
        checked={on ?? profile.data.autoAccept}
        onChange={async (v) => {
          setOn(v);
          setError(null);
          try {
            await api.updateTeacherSettings({ autoAccept: v });
          } catch (e) {
            setOn(!v);
            setError(errorText(e, locale));
          }
        }}
      />
      {error ? <ErrorNote>{error}</ErrorNote> : null}
    </View>
  );
}

const s = StyleSheet.create({
  month: { flexDirection: "row", alignItems: "center" },
  week: { flexDirection: "row", gap: spacing.xxs },
  weekDay: { flex: 1, minWidth: 0 },
  slot: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  answer: { flexDirection: "row", alignItems: "center", gap: spacing.xl },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
});
