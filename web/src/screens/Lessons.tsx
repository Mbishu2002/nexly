import { Avatar, Button, Chip, Icon, Loader, ProgressBar, SectionHeader, TabHeader } from "../components/ui";
import { api } from "../lib/api";
import { useQuery } from "../lib/hooks";
import { splitDateLabel } from "@shared/dates";
import { useI18n } from "../lib/i18n";
import { Link } from "../lib/router";

export default function Lessons() {
  const { t, locale } = useI18n();
  const lessons = useQuery((o) => api.listUpcomingLessons(o));
  const courses = useQuery((o) => api.listCourses(o));

  return (
    <div className="screen">
      <TabHeader title={t("lessons", "title")}>
        <Link to="/settings/timezone" className="plain-link">
          <Chip label={t("common", "timezone")} icon="schedule" />
        </Link>
      </TabHeader>

      <div className="content content-loose">
        <section>
          <Loader query={lessons}>
            {(list) => (
              <>
                <SectionHeader title={t("lessons", "upcoming")} trailing={`${list.length} ${t("lessons", "upcomingCount")}`} />
                <div className="agenda">
                  {list.map((l, i) => {
                    const when = splitDateLabel(l.date, locale);
                    const next = i === 0;
                    return (
                      <div key={l.id} className={`agenda-row${next ? " next" : ""}`}>
                        <Link to={`/lesson/${l.id}`} className="agenda-main plain-link">
                          {when ? (
                            <span className="date-badge" aria-hidden="true">
                              <span className="t-micro">{when.weekday}</span>
                              <span className="t-title num">{when.day}</span>
                            </span>
                          ) : (
                            <Avatar name={l.teacher} uri={l.avatar} size={52} />
                          )}
                          <span className="grow stack-sm gap-2xs">
                            <span className="row">
                              <span className="t-subheading clamp1">{l.topic}</span>
                              {next ? <Chip label={t("lessons", "soon")} tone="secondary" icon="bolt" /> : null}
                            </span>
                            <span className="t-label muted clamp1">
                              {l.teacher} · {l.duration} min
                            </span>
                            <span className="row gap-xs t-label">
                              <Icon name="schedule" size={15} color="var(--primary)" />
                              <span className="semibold">{when ? l.time : `${l.date} · ${l.time}`}</span>
                              <span className="t-caption muted">({l.tz})</span>
                            </span>
                          </span>
                        </Link>
                        <div className="agenda-actions">
                          <Button variant="link" className="quiet" label={t("common", "message")} to="/messages" />
                          {next ? (
                            <Button size="sm" label={t("lessons", "join")} icon="videocam" to={`/classroom/${l.id}`} />
                          ) : (
                            <Button variant="link" label={t("lessons", "details")} to={`/lesson/${l.id}`} />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </Loader>
        </section>

        <Link to="/groups" className="list-row entry-row">
          <span className="tile c-tertiary">
            <Icon name="groups" size={22} />
          </span>
          <span className="grow stack-sm gap-2xs">
            <span className="t-subheading">{t("groups", "entry")}</span>
            <span className="t-label muted">{t("groups", "entryHint")}</span>
          </span>
          <Icon name="chevron-right" size={20} color="var(--outline)" />
        </Link>

        <section>
          <SectionHeader title={t("lessons", "coursesTitle")} trailing={t("lessons", "progress")} />
          <Loader query={courses}>
            {(list) => (
              <div className="course-list">
                {list.map((c) => {
                  const pct = c.lessons ? c.completed / c.lessons : 0;
                  const done = c.lessons > 0 && c.completed === c.lessons;
                  return (
                    <Link key={c.id} to={`/course/${c.id}`} className="course-row plain-link">
                      <span className={`tile${done ? " c-tertiary" : ""}`}>
                        <Icon name={done ? "workspace-premium" : "play-circle-outline"} size={22} />
                      </span>
                      <span className="grow stack-sm gap-sm">
                        <span className="stack-sm gap-2xs">
                          <span className="t-subheading clamp1">{c.title}</span>
                          <span className="t-label muted clamp1">
                            {c.teacher} · {c.level} · ~{c.minutes} {t("lessons", "perLesson")}
                          </span>
                        </span>
                        <span className="row gap-md">
                          <span className="grow"><ProgressBar value={pct} /></span>
                          {done ? (
                            <Chip label={t("lessons", "done")} tone="tertiary" icon="check" />
                          ) : (
                            <span className="t-micro muted num">
                              {c.completed}/{c.lessons} · <span className="c-primary">{Math.round(pct * 100)}%</span>
                            </span>
                          )}
                        </span>
                      </span>
                      <Icon name="chevron-right" size={20} color="var(--outline)" />
                    </Link>
                  );
                })}
              </div>
            )}
          </Loader>
        </section>
      </div>
    </div>
  );
}

