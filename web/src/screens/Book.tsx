import { useState } from "react";
import { dayParts, monthLabel, shortDate, zoneLabel } from "@shared/dates";
import { errorText } from "@shared/errors";
import { AppBar, Avatar, Button, ErrorNote, Icon, Loader, RadioGroup, Section, Success } from "../components/ui";
import { api } from "../lib/api";
import { useQuery, useWide } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import type { ScreenProps } from "../lib/screen";
import { useWebT } from "../lib/webStrings";

/* Booking spends one Pass credit. With none left, the main action goes to
 * the Pass page, which leads back here with the same time still chosen. */
export default function Book({ params, query }: ScreenProps) {
  const { id } = params;
  const { t, locale, fill } = useI18n();
  const w = useWebT();
  const wide = useWide();
  // Set when moving an existing lesson instead of booking a new one.
  const moving = query.get("move");
  const student = useQuery((o) => api.getStudent(o));
  const credits = student.data?.passCredits;
  const broke = !moving && credits === 0;
  const teacherQuery = useQuery((o) => api.getTeacher(id, o), [id]);
  const daysQuery = useQuery((o) => api.getAvailability(id, o), [id]);
  const typesQuery = useQuery((o) => api.listLessonTypes(o));

  const [type, setType] = useState(query.get("type") ?? "trial");
  const [day, setDay] = useState<string | null>(query.get("date"));
  const [picked, setSlot] = useState<string | null>(query.get("slot"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);

  const days = daysQuery.data ?? [];
  const activeDay = days.find((d) => d.date === day) ?? days[0];
  const activeType = typesQuery.data?.find((x) => x.id === type);
  // A time from the address may have been taken since.
  const slot = picked && activeDay?.slots.includes(picked) ? picked : null;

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
    return (
      <Success
        icon={<Icon name="check" size={40} />}
        title={t("booking", moving ? "movedTitle" : "doneTitle")}
        body={
          <>
            {[moving ? null : activeType?.label, teacherQuery.data?.name].filter(Boolean).join(" · ")}
            <br />
            {shortDate(activeDay.date, locale)}, {picked} ({zoneLabel(activeDay.tz)})
            <p className="t-label mt-sm">{t("booking", "doneReminder")}</p>
          </>
        }
      >
        <Button label={t("booking", "seeLessons")} to="/lessons" />
        <Button variant="link" label={t("booking", "backToDiscover")} to="/discover" />
      </Success>
    );
  }

  const here = new URLSearchParams({ type, ...(activeDay && slot ? { date: activeDay.date, slot } : {}) });
  const when = activeDay && slot ? `${shortDate(activeDay.date, locale)}, ${slot}` : null;
  const cta = (
    <>
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      {broke ? (
        <Button full={!wide} label={w("getPass")} to={`/pass?next=${encodeURIComponent(`/book/${id}?${here}`)}`} />
      ) : (
        <Button
          full={!wide}
          busy={busy}
          disabled={!slot}
          label={slot ? t("booking", moving ? "confirmMove" : "confirmCta") : t("booking", "ctaEmpty")}
          onClick={confirm}
        />
      )}
    </>
  );
  const cost = moving
    ? t("booking", "moveBody")
    : broke
      ? t("booking", "noCredit")
      : credits === undefined
        ? t("booking", "oneCredit")
        : `${t("booking", "oneCredit")}. ${fill(t("booking", "balance"), { n: credits })}`;

  return (
    <div className="screen">
      <AppBar close title={t("booking", moving ? "moveTitle" : "title")} fallback={moving ? `/lesson/${moving}` : `/teacher/${id}`} />
      <div className="content">
        <div className="split">
          <div className="sections">
            <Loader query={teacherQuery} skeleton="text">
              {(teacher) =>
                teacher ? (
                  <div className="row gap-lg">
                    <Avatar name={teacher.name} uri={teacher.avatar} size={56} />
                    <span className="grow">
                      <span className="t-subheading block">{teacher.name}</span>
                      <span className="t-label muted">{teacher.headline}</span>
                    </span>
                  </div>
                ) : (
                  <p className="t-label muted">{t("teacher", "notFound")}</p>
                )
              }
            </Loader>

            {moving ? null : (
              <Section title={t("booking", "lessonType")}>
                <Loader query={typesQuery}>
                  {(types) => (
                    <RadioGroup className="options" label={t("booking", "lessonType")}>
                      {types.map((lt) => {
                        const on = type === lt.id;
                        return (
                          <button key={lt.id} type="button" role="radio" aria-checked={on} className={`choice${on ? " on" : ""}`} onClick={() => setType(lt.id)}>
                            <span className="radio" />
                            <span className="grow">
                              <span className="t-subheading block">{lt.label}</span>
                              <span className="t-label muted">{lt.note}</span>
                            </span>
                            <span className="t-label nowrap">{lt.duration} min</span>
                          </button>
                        );
                      })}
                    </RadioGroup>
                  )}
                </Loader>
              </Section>
            )}

            <Section title={t("booking", "pickSlot")} action={<span className="t-label muted">{monthLabel(days.map((d) => d.date), locale)}</span>}>
              <Loader query={daysQuery} skeleton="days">
                {(list) =>
                  list.length === 0 ? (
                    <p className="t-label muted">{t("booking", "noSlots")}</p>
                  ) : (
                    <div className="stack gap-lg">
                      <RadioGroup className="days" label={t("booking", "pickSlot")}>
                        {list.map((d) => {
                          const on = activeDay?.date === d.date;
                          const parts = dayParts(d.date, locale);
                          return (
                            <button
                              key={d.date}
                              type="button"
                              role="radio"
                              aria-checked={on}
                              aria-label={shortDate(d.date, locale)}
                              className={`day${on ? " on" : ""}`}
                              onClick={() => {
                                setDay(d.date);
                                setSlot(null);
                              }}
                            >
                              <span className="mini">{parts.weekday}</span>
                              <span className="t-heading">{parts.day}</span>
                            </button>
                          );
                        })}
                      </RadioGroup>
                      <RadioGroup className="slots" label={activeDay ? shortDate(activeDay.date, locale) : undefined}>
                        {(activeDay?.slots ?? []).map((x) => (
                          <button key={x} type="button" role="radio" aria-checked={slot === x} className={`slot num${slot === x ? " on" : ""}`} onClick={() => setSlot(x)}>
                            {x}
                          </button>
                        ))}
                      </RadioGroup>
                      <p className="t-label muted">{fill(t("booking", "tzNote"), { tz: zoneLabel(list[0]!.tz) })}</p>
                    </div>
                  )
                }
              </Loader>
            </Section>
          </div>

          <aside className="aside-sticky">
            <Section title={t("booking", "summary")}>
              <div className="stack-sm">
                {activeType && !moving ? (
                  <p className="t-body">
                    {activeType.label} · {activeType.duration} min
                  </p>
                ) : null}
                <p className={`t-body${when ? " bold" : " muted"}`}>{when ?? t("booking", "ctaEmpty")}</p>
                <p className="t-label muted">{cost}</p>
              </div>
            </Section>
            {wide ? <div className="stack items-start">{cta}</div> : null}
          </aside>
        </div>
      </div>
      {wide ? null : (
        <div className="footer-bar">
          <div className="footer-inner">
            {when ? <p className="t-label center">{when}</p> : null}
            {cta}
          </div>
        </div>
      )}
    </div>
  );
}
