import { useEffect, useState } from "react";
import { addDays, fullDate, monthLabel, shortDate, untilLabel } from "@shared/dates";
import { errorText } from "@shared/errors";
import { MoreMenu, type MenuItem } from "../../components/MoreMenu";
import { TeacherHeader } from "../../components/TeacherHeader";
import { Avatar, Button, Chip, ConfirmDialog, DateBadge, ErrorNote, Icon, Loader, RadioGroup, Row, Section, Status, Switch } from "../../components/ui";
import { api, type NextSession, type Slot } from "../../lib/api";
import { useMutation, useQuery, useWide } from "../../lib/hooks";
import { useI18n } from "../../lib/i18n";
import { Link } from "../../lib/router";

/** Hourly starts offered in the slot editor (50-minute lessons). */
const TIMES = Array.from({ length: 16 }, (_, i) => `${String(6 + i).padStart(2, "0")}:00`);
const REPEATS = [0, 3, 7, 11];

export default function Schedule() {
  const { t, fill, locale } = useI18n();
  const wide = useWide();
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
  const loaded = useQuery((o) => api.listSlots(day, o), [day], { keep: true });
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

  const upNext = (
    <Loader query={next} skeleton="text">
      {(n) => <Next session={n} />}
    </Loader>
  );

  return (
    <div className="screen">
      <TeacherHeader title={t("tabs", "planning")} />
      <div className="content">
        <div className="split">
          <div className="sections">
            {wide ? null : upNext}
            <Requests
              onAnswered={() => {
                loaded.refetch();
                days.refetch();
                next.refetch();
              }}
            />

            <section>
              <div className="section-header items-center">
                <h2 className="t-heading">{shown.length ? monthLabel(shown.map((d) => d.date), locale) : ""}</h2>
                <span className="row gap-xs">
                  {week && !today ? <Button variant="link" label={t("teacherSchedule", "today")} onClick={() => setWeek("")} /> : null}
                  <button type="button" className="icon-btn muted" aria-label={t("teacherSchedule", "prevWeek")} onClick={() => move(-1)}>
                    <Icon name="chevron-left" />
                  </button>
                  <button type="button" className="icon-btn muted" aria-label={t("teacherSchedule", "nextWeek")} onClick={() => move(1)}>
                    <Icon name="chevron-right" />
                  </button>
                </span>
              </div>
              <Loader query={days} skeleton="days">
                {(list) => (
                  <RadioGroup className="days week" label={t("teacherSchedule", "planningTitle")}>
                    {list.map((d) => (
                      <button key={d.date} type="button" role="radio" aria-checked={day === d.date} className={`day${day === d.date ? " on" : ""}`} onClick={() => setPicked(d.date)}>
                        <span className="mini">{d.day}</span>
                        <span className="t-heading num">{Number(d.date.slice(8, 10))}</span>
                        <span className={`dot${d.lessons ? "" : d.open ? " open" : " none"}`} aria-hidden="true" />
                        <span className="sr">{fill(t("teacherSchedule", "dayCount"), { lessons: d.lessons, open: d.open })}</span>
                      </button>
                    ))}
                  </RadioGroup>
                )}
              </Loader>
            </section>

            <Section title={day ? fullDate(day, locale) : ""}>
              {error ? <ErrorNote>{error}</ErrorNote> : null}
              <Loader query={loaded}>
                {(fetched) => {
                  const list = slots ?? fetched;
                  if (!list.length) return <p className="t-body muted">{t("teacherSchedule", "noSlots")}</p>;
                  return (
                    <div>
                      {list.map((s) => (
                        <SlotRow key={s.id} slot={s} act={act} onCancel={() => setCancelling(s)} />
                      ))}
                    </div>
                  );
                }}
              </Loader>
              {day && (!today || day >= today) && loaded.data ? (
                <OpenTimes
                  key={day}
                  day={day}
                  taken={(slots ?? loaded.data).map((s) => s.start)}
                  onSaved={(list) => {
                    setSlots(list);
                    days.refetch();
                  }}
                />
              ) : null}
            </Section>
          </div>

          <aside className="aside-sticky">
            {wide ? upNext : null}
            <Groups />
            <AutoAccept />
          </aside>
        </div>
      </div>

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
    </div>
  );
}

function SlotRow({ slot: s, act, onCancel }: { slot: Slot; act: (change: () => Promise<Slot[]>) => Promise<void>; onCancel: () => void }) {
  const { t, locale } = useI18n();
  const free = s.state === "open" || s.state === "blocked";
  const to = s.group ? (s.lessonId ? `/groups/${s.lessonId}` : null) : s.studentId ? `/student/${s.studentId}` : null;
  const title = s.group ? s.title : (s.student ?? s.statusLabel);
  const meta = s.group ? s.seats && `${t("lessons", "group")} · ${s.seats}` : s.student ? s.title : null;
  const items: MenuItem[] =
    !s.group && s.lessonId && (s.state === "booked" || s.state === "next")
      ? [
          { icon: "attach-file", label: t("teacherLibrary", "pickTitle"), to: `/teacher-library?lessonId=${s.lessonId}` },
          { icon: "event-busy", label: t("teacherSchedule", "cancelLesson"), danger: true, onClick: onCancel },
        ]
      : [];
  return (
    <div className={`slot-row${free ? " free" : ""}`}>
      <span className="slot-time num">
        <span className="t-subheading block">{s.start}</span>
        <span className="t-label muted">{s.end}</span>
      </span>
      <span className="grow">
        {to ? (
          <Link to={to} className="plain-link t-subheading block">
            {title}
          </Link>
        ) : (
          <span className={`block ${free ? "t-body muted" : "t-subheading"}`}>{title}</span>
        )}
        {meta ? <span className="t-label muted">{meta}</span> : null}
      </span>
      {s.state === "next" ? <Status label={s.statusLabel} /> : s.state === "pending" ? <Status tone="soon" label={s.statusLabel} /> : null}
      {s.state === "open" ? (
        <Button variant="link" className="quiet" label={t("teacherSchedule", "removeSlot")} onClick={() => act(() => api.deleteSlot(s.id, { locale }))} />
      ) : s.state === "blocked" ? (
        <Button variant="link" label={t("teacherSchedule", "unblockSlot")} onClick={() => act(() => api.unblockSlot(s.id, { locale }))} />
      ) : s.state === "pending" && s.lessonId ? (
        <span className="row gap-lg">
          <Button variant="link" className="quiet" label={t("teacherSchedule", "decline")} onClick={() => act(() => api.declineLesson(s.lessonId!, { locale }))} />
          <Button variant="link" label={t("teacherSchedule", "accept")} onClick={() => act(() => api.acceptLesson(s.lessonId!, { locale }))} />
        </span>
      ) : null}
      {items.length ? <MoreMenu label={t("common", "more")} items={items} /> : null}
    </div>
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
        <div key={r.id} className="request-row">
          <DateBadge iso={r.day} />
          <span className="grow">
            <Link to={`/student/${r.studentId}`} className="plain-link t-subheading block">
              {r.student}
            </Link>
            <span className="t-label muted">
              {shortDate(r.day, locale)}, {r.clock} · {r.topic}
            </span>
          </span>
          <span className="row gap-lg request-actions">
            <Button variant="link" className="quiet" disabled={busy !== null} label={t("teacherSchedule", "decline")} onClick={() => answer(r.id, false)} />
            <Button variant="link" busy={busy === r.id} label={t("teacherSchedule", "accept")} onClick={() => answer(r.id, true)} />
          </span>
        </div>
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
  if (!open) return <Button variant="link" label={t("teacherSchedule", "addSlots")} onClick={() => setOpen(true)} />;
  return (
    <div className="stack mt-lg">
      <h3 className="t-subheading">{t("teacherSchedule", "pickTimes")}</h3>
      <div className="row-wrap gap-sm">
        {TIMES.filter((x) => !taken.includes(x)).map((x) => (
          <Chip key={x} label={x} selected={times.includes(x)} onClick={() => setTimes((p) => (p.includes(x) ? p.filter((y) => y !== x) : [...p, x]))} />
        ))}
      </div>
      <label className="field">
        <span className="label">{t("teacherSchedule", "repeat")}</span>
        <select className="select" value={repeat} onChange={(e) => setRepeat(Number(e.target.value))}>
          {REPEATS.map((n) => (
            <option key={n} value={n}>
              {n ? fill(t("teacherSchedule", "repeatWeeks"), { n: n + 1 }) : t("teacherSchedule", "repeatNone")}
            </option>
          ))}
        </select>
      </label>
      {save.error ? <ErrorNote>{errorText(save.error, locale)}</ErrorNote> : null}
      <div className="row gap-xl">
        <Button
          busy={save.pending}
          disabled={!times.length}
          label={t("teacherSchedule", "saveSlots")}
          onClick={async () => {
            const list = await save.run({ day, times: [...times].sort(), repeatWeeks: repeat });
            if (!list) return;
            setTimes([]);
            setOpen(false);
            onSaved(list);
          }}
        />
        <Button variant="link" className="quiet" label={t("common", "cancel")} onClick={() => setOpen(false)} />
      </div>
    </div>
  );
}

function Next({ session: n }: { session: NextSession | null }) {
  const { t, locale } = useI18n();
  if (!n) return <p className="t-body muted">{t("teacherSchedule", "noNext")}</p>;
  const who = n.student || n.topic;
  return (
    <section className="stack">
      <h2 className="t-heading">{t("lessons", "next")}</h2>
      <div className="row gap-lg">
        <Avatar name={who} size={56} />
        <span className="grow">
          <Link to={n.kind === "single" ? `/student/${n.studentId}` : `/groups/${n.id}`} className="plain-link t-subheading block">
            {who}
          </Link>
          <span className="t-label block">
            <strong className="num">{n.at}</strong> · {n.inMinutes === 0 ? t("teacherSchedule", "now") : `${t("teacherSchedule", "inMinutes")} ${untilLabel(n.inMinutes, locale)}`}
          </span>
          {n.student ? <span className="t-label muted">{n.topic}</span> : null}
        </span>
      </div>
      {n.joinable ? (
        <Button className="self-start" icon="videocam" label={t("teacherSchedule", "openRoom")} to={`/classroom/${n.id}`} />
      ) : (
        <p className="t-label muted">{t("lessonDetail", "notYet")}</p>
      )}
    </section>
  );
}

function Groups() {
  const { t, locale } = useI18n();
  const query = useQuery((o) => api.listOwnGroups(o));
  return (
    <Section title={t("groups", "title")} action={<Button variant="link" label={t("groups", "new")} to="/groups/new" />}>
      <Loader query={query}>
        {(list) =>
          list.length ? (
            <div>
              {list.map((g) => (
                <Row key={g.id} to={`/groups/${g.id}`} title={g.topic} meta={`${shortDate(g.date, locale)}, ${g.time} · ${g.booked}/${g.capacity}`} />
              ))}
            </div>
          ) : (
            <p className="t-label muted">{t("groups", "noneOwn")}</p>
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
  const value = on ?? profile.data?.autoAccept ?? false;
  if (!profile.data) return null;
  return (
    <div>
      <div className="row gap-lg">
        <span className="grow">
          <span className="t-body block">{t("teacherSchedule", "autoAccept")}</span>
          <span className="t-label muted">{t("teacherSchedule", "autoAcceptHint")}</span>
        </span>
        <Switch
          checked={value}
          label={t("teacherSchedule", "autoAccept")}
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
      </div>
      {error ? <ErrorNote>{error}</ErrorNote> : null}
    </div>
  );
}
