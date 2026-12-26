import { useState } from "react";
import { AppBar, Avatar, Button, Chip, ErrorNote, Icon, Loader, SectionHeader, Success } from "../components/ui";
import { api } from "../lib/api";
import { useQuery } from "../lib/hooks";
import { dayParts, monthLabel, shortDate, zoneLabel } from "@shared/dates";
import { useI18n } from "../lib/i18n";
import { useWebT } from "../lib/webStrings";
import type { ScreenProps } from "../lib/screen";

/* Booking spends Pass credits; no price or checkout here, as in the app. */
export default function Book({ params, query }: ScreenProps) {
  const { id } = params;
  const { t, locale, fill } = useI18n();
  const w = useWebT();
  // Set when moving an existing lesson instead of booking a new one.
  const moving = query.get("move");
  const student = useQuery((o) => api.getStudent(o));
  const credits = student.data?.passCredits;
  const broke = !moving && credits === 0;
  const teacherQuery = useQuery((o) => api.getTeacher(id, o), [id]);
  const daysQuery = useQuery((o) => api.getAvailability(id, o), [id]);
  const typesQuery = useQuery((o) => api.listLessonTypes(o));

  const [type, setType] = useState("trial");
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);

  const days = daysQuery.data ?? [];
  const activeDay = days.find((d) => d.date === (day ?? days[0]?.date));
  const activeType = typesQuery.data?.find((x) => x.id === type);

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
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (confirmed && activeDay) {
    return (
      <Success
        icon={<Icon name="check" size={40} />}
        title={t("booking", moving ? "movedTitle" : "doneTitle")}
        body={
          <>
            {moving || !activeType ? "" : `${activeType.label} · `}
            {teacherQuery.data?.name}
            <br />
            {shortDate(activeDay.date, locale)} · {slot} ({zoneLabel(activeDay.tz)})
            <p className="t-label mt-sm">{t("booking", "doneReminder")}</p>
          </>
        }
      >
        <Button full label={t("booking", "seeLessons")} icon="calendar-month" to="/lessons" />
        <Button full variant="text" label={t("booking", "backToDiscover")} to="/discover" />
      </Success>
    );
  }

  const cta = (
    <>
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      {broke ? <Button full icon="confirmation-number" label={w("buyCredits")} to="/pass" /> : <Button
        full
        busy={busy}
        disabled={!slot}
        icon={slot ? "check" : undefined}
        label={slot && activeDay ? `${t("booking", "confirm")} ${shortDate(activeDay.date, locale)} · ${slot}` : t("booking", "ctaEmpty")}
        onClick={confirm}
      />}
    </>
  );

  return (
    <div className="screen">
      <AppBar close title={t("booking", moving ? "moveTitle" : "title")} fallback={moving ? `/lesson/${moving}` : `/teacher/${id}`} />
      <div className="content">
        <div className="split">
          <div className="stack-lg">
            {moving ? null : <section>
              <SectionHeader title={t("booking", "lessonType")} />
              <Loader query={typesQuery}>
                {(types) => (
                  <div className="options" role="radiogroup" aria-label={t("booking", "lessonType")}>
                    {types.map((lt) => {
                      const on = type === lt.id;
                      return (
                        <button key={lt.id} type="button" role="radio" aria-checked={on} className={`choice${on ? " on" : ""}`} onClick={() => setType(lt.id)}>
                          <span className="radio" />
                          <span className="grow">
                            <span className={`t-body block${on ? " bold" : ""}`}>{lt.label}</span>
                            <span className="t-caption muted">{lt.note}</span>
                          </span>
                          <Chip label={`${lt.duration} min`} />
                        </button>
                      );
                    })}
                  </div>
                )}
              </Loader>
            </section>}

            <section>
              <SectionHeader title={t("booking", "pickSlot")} trailing={monthLabel((daysQuery.data ?? []).map((d) => d.date), locale)} />
              <Loader query={daysQuery}>
                {(list) => list.length === 0 ? <p className="t-label muted">{t("booking", "noSlots")}</p> : (
                  <div className="stack">
                    <div className="days" role="radiogroup" aria-label={t("booking", "pickSlot")}>
                      {list.map((d) => {
                        const on = (day ?? list[0]?.date) === d.date;
                        return (
                          <button
                            key={d.date}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            aria-label={`${d.day} ${d.date}`}
                            className={`day${on ? " on" : ""}`}
                            onClick={() => {
                              setDay(d.date);
                              setSlot(null);
                            }}
                          >
                            <span className="mini">{dayParts(d.date, locale).weekday}</span>
                            <span className="t-heading">{dayParts(d.date, locale).day}</span>
                            <span className="dot" />
                          </button>
                        );
                      })}
                    </div>
                    <div className="slots" role="radiogroup" aria-label={activeDay ? `${activeDay.day} ${activeDay.date}` : undefined}>
                      {(activeDay?.slots ?? []).map((x) => (
                        <button key={x} type="button" role="radio" aria-checked={slot === x} className={`slot${slot === x ? " on" : ""}`} onClick={() => setSlot(x)}>
                          {x}
                        </button>
                      ))}
                    </div>
                    <p className="t-caption muted">{fill(t("booking", "tzNote"), { tz: zoneLabel(list[0]!.tz) })}</p>
                  </div>
                )}
              </Loader>
            </section>
          </div>

          <aside className="aside-sticky">
            <Loader query={teacherQuery}>
              {(teacher) =>
                teacher ? (
                  <div className="row gap-md">
                    <Avatar name={teacher.name} uri={teacher.avatar} size={46} />
                    <span className="grow">
                      <span className="t-subheading clamp1 block">{teacher.name}</span>
                      <span className="t-caption muted">{teacher.city}</span>
                    </span>
                    {teacher.trial ? <Chip label={teacher.trial} tone="secondary" icon="bolt" /> : null}
                  </div>
                ) : (
                  <p className="t-label muted">{t("teacher", "notFound")}</p>
                )
              }
            </Loader>
            <p className="row-top gap-sm t-caption muted">
              <Icon name="confirmation-number" size={16} color="var(--tertiary)" />
              <span>
                <span className="semibold c-on-surface block">{t("booking", "passTitle")}</span>
                {moving ? t("booking", "moveBody") : credits === undefined ? null : fill(t("booking", "passBody"), { n: String(credits) })}
              </span>
            </p>
            <div className="footer-bar inline-wide">
              <div className="footer-inner">{cta}</div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
