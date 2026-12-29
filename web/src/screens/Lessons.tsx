import { useState } from "react";
import { zoneLabel } from "@shared/dates";
import { CourseRow } from "../components/CourseRow";
import { Avatar, Button, DateBadge, Empty, ErrorNote, Icon, Loader, Row, Section, Status, TabHeader } from "../components/ui";
import { api, type Lesson } from "../lib/api";
import { useOpenChat } from "../lib/chat";
import { useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { Link } from "../lib/router";

/** Pending and cancelled are worth saying; confirmed and completed are not. */
function LessonStatus({ lesson: l }: { lesson: Lesson }) {
  if (l.status === "pending") return <Status label={l.statusLabel} tone="soon" />;
  if (l.status === "cancelled") return <Status label={l.statusLabel} tone="neutral" />;
  return null;
}

function LessonRow({ lesson: l }: { lesson: Lesson }) {
  const { t } = useI18n();
  return (
    <Row
      to={`/lesson/${l.id}`}
      lead={<DateBadge iso={l.day} />}
      title={l.topic}
      // The badge has the date already; "Today" and "Tomorrow" still help.
      meta={[/\d/.test(l.date) ? l.time : `${l.date}, ${l.time}`, `${l.duration} min`, l.teacher, l.kind === "group" ? t("lessons", "group") : null].filter(Boolean).join(" · ")}
      trailing={
        <>
          <LessonStatus lesson={l} />
          <Icon name="chevron-right" size={20} color="var(--outline)" />
        </>
      }
    />
  );
}

/** What the page is for: the lesson that comes next. */
function NextLesson({ lesson: l }: { lesson: Lesson }) {
  const { t, fill } = useI18n();
  const chat = useOpenChat();
  return (
    <section className="next-lesson">
      <Avatar name={l.teacher} uri={l.avatar} size={88} />
      <div className="grow stack-sm">
        <h2 className="t-heading">
          <Link to={`/lesson/${l.id}`} className="plain-link">
            {l.topic}
          </Link>
        </h2>
        <p className="t-body">
          <strong>
            {l.date}, {l.time}
          </strong>{" "}
          <span className="muted">
            · {l.duration} min · {fill(t("lessons", "withTeacher"), { name: l.teacher })}
          </span>
        </p>
        <LessonStatus lesson={l} />
        <div className="row-wrap gap-lg">
          {l.joinable ? <Button label={t("lessons", "join")} icon="videocam" to={`/classroom/${l.id}`} /> : null}
          <Button variant="link" busy={chat.busy} label={t("common", "message")} onClick={() => chat.open(l.teacherId)} />
        </div>
        {chat.error ? <ErrorNote>{chat.error}</ErrorNote> : null}
      </div>
    </section>
  );
}

export default function Lessons() {
  const { t } = useI18n();
  const lessons = useQuery((o) => api.listUpcomingLessons(o));
  const past = useQuery((o) => api.listPastLessons(o));
  const courses = useQuery((o) => api.listCourses(o));
  const [allPast, setAllPast] = useState(false);

  return (
    <div className="screen">
      <TabHeader title={t("lessons", "title")}>
        {lessons.data?.[0] ? (
          <Button variant="link" className="quiet" label={zoneLabel(lessons.data[0].tz)} icon="schedule" to="/settings/timezone" />
        ) : null}
      </TabHeader>

      <div className="content">
        <Loader query={lessons}>
          {([next, ...later]) =>
            next ? (
              <>
                <NextLesson lesson={next} />
                {later.length ? (
                  <Section title={t("lessons", "later")}>
                    {later.map((l) => (
                      <LessonRow key={l.id} lesson={l} />
                    ))}
                  </Section>
                ) : null}
              </>
            ) : (
              <Empty icon="event-available">
                {t("lessons", "noUpcoming")}
                <br />
                <Button variant="link" label={t("lessons", "findTeacher")} to="/discover" />
              </Empty>
            )
          }
        </Loader>

        <Section title={t("groups", "entry")}>
          <Row
            to="/groups"
            lead={
              <span className="lead-icon">
                <Icon name="groups" size={26} />
              </span>
            }
            title={t("groups", "entryHint")}
            meta={t("groups", "leadShort")}
          />
        </Section>

        <Section title={t("lessons", "coursesTitle")} action={<Button variant="link" label={t("lessons", "browseCourses")} to="/courses" />}>
          <Loader query={courses}>
            {(list) => {
              const mine = list.filter((c) => c.enrolled);
              return mine.length ? (
                <div className="course-list">
                  {mine.map((c) => (
                    <CourseRow key={c.id} course={c} />
                  ))}
                </div>
              ) : (
                <p className="t-label muted">{t("lessons", "noCourses")}</p>
              );
            }}
          </Loader>
        </Section>

        <Section title={t("lessons", "past")}>
          <Loader query={past}>
            {(list) => (
              <>
                {list.length === 0 ? <p className="t-label muted">{t("lessons", "noPast")}</p> : null}
                {(allPast ? list : list.slice(0, 3)).map((l) => (
                  <LessonRow key={l.id} lesson={l} />
                ))}
                {list.length > 3 && !allPast ? <Button variant="link" label={t("lessons", "allPast")} onClick={() => setAllPast(true)} /> : null}
              </>
            )}
          </Loader>
        </Section>
      </div>
    </div>
  );
}
