import { Avatar, Button, Card, Chip, Icon, Loader, ProgressBar, SectionHeader, TabHeader } from "../components/ui";
import { api } from "../lib/api";
import { useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { Link } from "../lib/router";

export default function Lessons() {
  const { t } = useI18n();
  const lessons = useQuery((o) => api.listUpcomingLessons(o));
  const courses = useQuery((o) => api.listCourses(o));

  return (
    <div className="screen">
      <TabHeader title={t("lessons", "title")}>
        <Link to="/settings/timezone" style={{ textDecoration: "none" }}>
          <Chip label={t("common", "timezone")} icon="schedule" />
        </Link>
      </TabHeader>

      <div className="content content-loose">
        <section>
          <Loader query={lessons}>
            {(list) => (
              <>
                <SectionHeader title={t("lessons", "upcoming")} trailing={`${list.length} ${t("lessons", "upcomingCount")}`} />
                <div className="grid grid-2">
                  {list.map((l, i) => (
                    <Card key={l.id} className="stack">
                      <Link to={`/lesson/${l.id}`} className="row" style={{ gap: 12, color: "inherit", textDecoration: "none" }}>
                        <Avatar name={l.teacher} uri={l.avatar} size={44} />
                        <span className="grow stack-sm" style={{ gap: 2 }}>
                          <span className="t-subheading clamp1">{l.topic}</span>
                          <span className="t-label muted">
                            {l.teacher} · {l.duration} min
                          </span>
                        </span>
                        {i === 0 ? <Chip label={t("lessons", "soon")} tone="secondary" icon="bolt" /> : <Icon name="chevron-right" size={20} color="var(--outline)" />}
                      </Link>
                      <div className="band band-primary t-label">
                        <Icon name="event" size={16} color="var(--primary)" />
                        <strong>
                          {l.date} · {l.time}
                        </strong>
                        <span className="t-caption muted">({l.tz})</span>
                      </div>
                      <div className="btn-row">
                        <Button variant="outlined" label={t("common", "message")} icon="chat-bubble-outline" to="/messages" />
                        <Button
                          label={i === 0 ? t("lessons", "join") : t("lessons", "details")}
                          icon={i === 0 ? "videocam" : "info-outline"}
                          to={i === 0 ? `/classroom/${l.id}` : `/lesson/${l.id}`}
                        />
                      </div>
                    </Card>
                  ))}
                </div>
              </>
            )}
          </Loader>
        </section>

        <Card to="/groups" className="row" >
          <span className="tile" style={{ color: "var(--tertiary)" }}>
            <Icon name="groups" size={22} />
          </span>
          <span className="grow stack-sm" style={{ gap: 2 }}>
            <span className="t-subheading">{t("groups", "entry")}</span>
            <span className="t-label muted">{t("groups", "entryHint")}</span>
          </span>
          <Icon name="chevron-right" size={20} color="var(--outline)" />
        </Card>

        <section>
          <SectionHeader title={t("lessons", "coursesTitle")} trailing={t("lessons", "progress")} />
          <Loader query={courses}>
            {(list) => (
              <div className="grid grid-2">
                {list.map((c) => {
                  const pct = c.lessons ? c.completed / c.lessons : 0;
                  const done = c.lessons > 0 && c.completed === c.lessons;
                  return (
                    <Card key={c.id} to={`/course/${c.id}`} className="stack" >
                      <span className="row" style={{ gap: 12 }}>
                        <span className="tile">
                          <Icon name={done ? "workspace-premium" : "play-circle-outline"} size={22} />
                        </span>
                        <span className="grow stack-sm" style={{ gap: 2 }}>
                          <span className="t-subheading clamp1">{c.title}</span>
                          <span className="t-label muted">
                            {c.teacher} · {c.level} · ~{c.minutes} {t("lessons", "perLesson")}
                          </span>
                        </span>
                        {done ? <Chip label={t("lessons", "done")} tone="tertiary" icon="check" /> : <Icon name="chevron-right" size={20} color="var(--outline)" />}
                      </span>
                      <ProgressBar value={pct} />
                      <span className="row t-micro" style={{ justifyContent: "space-between" }}>
                        <span className="muted">
                          {c.completed} / {c.lessons} {t("lessons", "lessonsLabel")}
                        </span>
                        <span style={{ color: "var(--primary)" }}>{Math.round(pct * 100)}%</span>
                      </span>
                    </Card>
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
