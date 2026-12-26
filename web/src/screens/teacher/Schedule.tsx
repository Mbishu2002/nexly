import { useEffect, useState } from "react";
import { TeacherHeader } from "../../components/TeacherHeader";
import { Avatar, Button, Chip, Icon, Loader, SectionHeader, Switch, type IconName } from "../../components/ui";
import { api, type Slot, type SlotState } from "../../lib/api";
import { useQuery } from "../../lib/hooks";
import { untilLabel } from "@shared/dates";
import { useI18n } from "../../lib/i18n";
import { Link, navigate } from "../../lib/router";

const stateStyle: Record<SlotState, { bg: string; border: string; icon: IconName; tint: string }> = {
  done: { bg: "var(--surface-low)", border: "var(--outline-variant)", icon: "check-circle", tint: "var(--tertiary)" },
  next: { bg: "var(--primary-fixed)", border: "var(--primary)", icon: "sensors", tint: "var(--primary)" },
  booked: { bg: "var(--surface-lowest)", border: "var(--outline-variant)", icon: "event-available", tint: "var(--primary)" },
  open: { bg: "var(--surface-lowest)", border: "var(--secondary-container)", icon: "lock-open", tint: "var(--secondary)" },
  blocked: { bg: "var(--surface-container)", border: "var(--outline-variant)", icon: "bedtime", tint: "var(--on-surface-variant)" },
  pending: { bg: "var(--secondary-fixed)", border: "var(--secondary)", icon: "hourglass-top", tint: "var(--secondary)" },
};

/** Hourly starts offered in the slot editor (50-minute lessons). */
const SLOT_TIMES = Array.from({ length: 15 }, (_, i) => `${String(7 + i).padStart(2, "0")}:00`);

export default function Schedule() {
  const { t, locale, fill } = useI18n();
  // Empty until a day is picked: the backend then defaults to today.
  const [day, setDay] = useState("");
  const [editing, setEditing] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [slotOverride, setSlotOverride] = useState<Slot[] | null>(null);
  const [slotError, setSlotError] = useState<string | null>(null);
  const [autoAccept, setAutoAccept] = useState<boolean | null>(null);
  const [autoAcceptError, setAutoAcceptError] = useState(false);

  const profile = useQuery((o) => api.getTeacherProfile(o));
  const next = useQuery((o) => api.getNextSession(o));
  const week = useQuery((o) => api.getWeek(o));
  const slots = useQuery((o) => api.listSlots(day, o), [day]);

  useEffect(() => setSlotOverride(null), [slots.data]);
  useEffect(() => {
    if (profile.data) setAutoAccept(profile.data.autoAccept);
  }, [profile.data]);

  const toggleAutoAccept = async (value: boolean) => {
    setAutoAccept(value);
    setAutoAcceptError(false);
    try {
      await api.updateTeacherSettings({ autoAccept: value });
    } catch {
      setAutoAccept(!value);
      setAutoAcceptError(true);
    }
  };

  const today = week.data?.find((d) => d.today)?.date ?? "";
  const selectedDay = day || today;

  const runSlots = async (call: () => Promise<Slot[]>) => {
    setSlotError(null);
    try {
      setSlotOverride(await call());
      return true;
    } catch (e) {
      setSlotError(e instanceof Error ? e.message : String(e));
      return false;
    }
  };

  const saveSlots = async () => {
    if (!selectedDay || picked.length === 0) return;
    if (await runSlots(() => api.addSlots({ day: selectedDay, times: picked }, { locale }))) {
      setPicked([]);
      setEditing(false);
    }
  };

  return (
    <div className="screen">
      <TeacherHeader />
      <div className="content">
        <Loader query={profile}>
          {(me) => (
            <>
              <div className="stack-sm">
                <h1 className="t-title">
                  {t("teacherSchedule", "greeting")}, {me.firstName}
                </h1>
                <p className="t-caption muted">{t("teacherSchedule", "greetingLead")}</p>
                <div className="row-wrap mt-xs">
                  <Chip label={me.badge} tone="tertiary" icon="verified" />
                  <Chip label={me.status} tone="secondary" />
                </div>
              </div>
              <div className="group figures">
                {(
                  [
                    { label: t("teacherSchedule", "today"), icon: "event-available", value: `${me.sessionsToday} ${t("teacherSchedule", "sessions")}`, hint: `${me.sessionsDone} ${t("teacherSchedule", "doneUpcoming")} • ${me.sessionsUpcoming} ${t("teacherSchedule", "upcoming")}` },
                    { label: t("teacherSchedule", "volume"), icon: "hourglass-top", value: `${me.hoursThisMonth}h`, hint: t("teacherSchedule", "volumeHint") },
                    { label: t("teacherSchedule", "quality"), icon: "star", value: `${me.rating}`, hint: `${me.reviews} ${t("teacherSchedule", "qualityHint")}` },
                  ] as const
                ).map((k) => (
                  <div key={k.label} className="figure">
                    <span className="t-micro muted">{k.label}</span>
                    <span className="row gap-xs">
                      <Icon name={k.icon} size={16} color="var(--primary)" />
                      <span className="t-heading">{k.value}</span>
                    </span>
                    <span className="t-caption muted">{k.hint}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </Loader>

        <div className="split">
          <div className="stack-lg">
            <section>
              <SectionHeader title={t("teacherSchedule", "planningTitle")} trailing={t("teacherSchedule", "planningHint")} />
              <Loader query={week}>
                {(days) => (
                  <div className="days" role="radiogroup" aria-label={t("teacherSchedule", "planningTitle")}>
                    {days.map((d) => {
                      const on = selectedDay === d.date;
                      return (
                        <button key={d.date} type="button" role="radio" aria-checked={on} className={`day${on ? " on" : ""}`} onClick={() => setDay(d.date)}>
                          <span className="mini">{d.today ? t("teacherSchedule", "today") : d.day}</span>
                          <span className="t-heading">{Number(d.date.slice(8, 10))}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </Loader>
              <Loader query={slots}>
                {(fetched) => {
                  const list = slotOverride ?? fetched;
                  return (
                    <div className="stack" style={{ marginTop: 16, minHeight: 80, gap: 12 }}>
                      {slotError ? <p className="error-text" role="alert">{slotError}</p> : null}
                      {list.length === 0 ? <p className="t-label muted">{t("teacherSchedule", "noSlots")}</p> : null}
                      {list.map((sl) => {
                        const st = stateStyle[sl.state];
                        return (
                          <div key={sl.id} className="tslot" style={{ background: st.bg, borderColor: st.border, borderWidth: sl.state === "next" ? 2 : 1 }}>
                            <div className="tslot-time">
                              <span className="t-subheading">{sl.start}</span>
                              <span className="t-caption muted">{sl.end}</span>
                            </div>
                            <div className="grow stack-sm gap-sm">
                              <span className="row">
                                <Icon name={st.icon} size={16} color={st.tint} />
                                <span className="t-subheading grow clamp1">{sl.student ?? sl.title}</span>
                                <Chip label={sl.statusLabel} tone={sl.state === "next" ? "primary" : "neutral"} />
                              </span>
                              {sl.student ? (
                                <span className="t-caption muted">
                                  {sl.studentMeta ? `${sl.studentMeta} · ` : ""}
                                  {sl.title}
                                </span>
                              ) : null}
                              {sl.note ? (
                                <span className="row t-caption muted">
                                  {sl.noteIcon ? <Icon name={sl.noteIcon} size={14} /> : null}
                                  {sl.note}
                                </span>
                              ) : null}
                              {sl.state === "open" && !sl.student ? (
                                <div>
                                  <Button variant="text" label={t("teacherSchedule", "blockSlot")} icon="block" onClick={() => runSlots(() => api.blockSlot(sl.id, { locale }))} />
                                </div>
                              ) : sl.state === "pending" && sl.lessonId ? (
                                <div className="btn-row">
                                  <Button variant="outlined" label={t("teacherSchedule", "decline")} icon="close" onClick={() => runSlots(() => api.declineLesson(sl.lessonId!, { locale }))} />
                                  <Button label={t("teacherSchedule", "accept")} icon="check" onClick={() => runSlots(() => api.acceptLesson(sl.lessonId!, { locale }))} />
                                </div>
                              ) : sl.state === "blocked" ? (
                                <div>
                                  <Button variant="text" label={t("teacherSchedule", "unblockSlot")} icon="lock-open" onClick={() => runSlots(() => api.unblockSlot(sl.id, { locale }))} />
                                </div>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                }}
              </Loader>
            </section>
          </div>

          <aside className="aside-sticky">
            <Loader query={next}>
              {(n) => n === null ? <p className="t-label muted">{t("teacherSchedule", "noNext")}</p> : (
                <div className="panel">
                  <span className="row">
                    <Chip label={n.inMinutes === 0 ? `${t("teacherSchedule", "now")} · ${n.at}` : `${t("teacherSchedule", "inMinutes")} ${untilLabel(n.inMinutes, locale)} · ${n.at}`} tone="secondary" icon="timer" />
                  </span>
                  <span className="row gap-md">
                    <Avatar name={n.student || n.topic} size={46} />
                    <span className="grow">
                      <span className="row">
                        <span className="t-subheading">{n.student || n.topic}</span>
                        {n.level ? <Chip label={n.level} tone="primary" /> : null}
                      </span>
                      {n.student ? <span className="t-caption muted">{n.topic}</span> : null}
                    </span>
                  </span>
                  {n.progress ? <p className="t-caption muted">{n.progress}</p> : null}
                  <div className="row-wrap gap-lg">
                    <Button label={t("teacherSchedule", "openRoom")} icon="videocam" disabled={!n.joinable} to={`/classroom/${n.id}`} />
                    {n.kind === "single" ? <><Button variant="link" className="quiet" label={t("teacherSchedule", "fileNotes")} to={`/student/${n.studentId}`} />
                    <Button
                      variant="link"
                      className="quiet"
                      label={t("teacherSchedule", "quickMessage")}
                      onClick={async () => {
                        // The thread id is on the learner record; fall back to their page.
                        const detail = await api.getLearner(n.studentId, { locale }).catch(() => null);
                        navigate(detail?.threadId ? `/chat/${detail.threadId}` : `/student/${n.studentId}`);
                      }}
                    /></> : null}
                  </div>
                </div>
              )}
            </Loader>

            <section>
              <SectionHeader title={t("teacherSchedule", "slotsTitle")} trailing={t("teacherSchedule", "slotsHint")} />
              <div className="well">
                <Button variant="link" label={t("teacherSchedule", "addSlots")} icon={editing ? "expand-less" : "add"} onClick={() => setEditing((v) => !v)} />
                {editing ? (
                  <div className="stack gap-md">
                    <p className="t-label muted">{fill(t("teacherSchedule", "pickTimes"), { day: selectedDay })}</p>
                    <div className="row-wrap">
                      {SLOT_TIMES.map((tm) => (
                        <Chip key={tm} label={tm} selected={picked.includes(tm)} onClick={() => setPicked((p) => (p.includes(tm) ? p.filter((x) => x !== tm) : [...p, tm]))} />
                      ))}
                    </div>
                    <Button full label={t("teacherSchedule", "saveSlots")} icon="check" disabled={picked.length === 0} onClick={saveSlots} />
                  </div>
                ) : null}
                <div className="row gap-md">
                  <Icon name="auto-mode" size={20} color="var(--primary)" />
                  <span className="grow">
                    <span className="t-body block">{t("teacherSchedule", "autoAccept")}</span>
                    <span className="t-caption muted">{t("teacherSchedule", "autoAcceptHint")}</span>
                  </span>
                  <Switch checked={Boolean(autoAccept)} label={t("teacherSchedule", "autoAccept")} onChange={toggleAutoAccept} />
                </div>
                {autoAcceptError ? <p className="error-text" role="alert">{t("settings", "saveError")}</p> : null}
                <Link to="/teacher-library" className="row" style={{ gap: 12, color: "inherit", textDecoration: "none", borderTop: "1px solid var(--outline-variant)", paddingTop: 16 }}>
                  <Icon name="menu-book" size={20} color="var(--primary)" />
                  <span className="grow">
                    <span className="t-body block">{t("teacherSchedule", "docsTitle")}</span>
                    <span className="t-caption muted">{t("teacherSchedule", "docsHint")}</span>
                  </span>
                  <Icon name="arrow-forward" size={18} color="var(--outline)" />
                </Link>
              </div>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
