import { useState } from "react";
import { AppBar, Button, Chip, Empty, Icon, Loader } from "../components/ui";
import { api } from "../lib/api";
import { useQuery } from "../lib/hooks";
import { splitDateLabel } from "@shared/dates";
import { useI18n } from "../lib/i18n";

/* Small-group classes. Joining spends one Pass credit (checked server-side). */
export default function Groups() {
  const { t, fill, locale } = useI18n();
  const query = useQuery((o) => api.listGroupSessions(o));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ id: string; message: string } | null>(null);

  const toggle = async (id: string, joined: boolean) => {
    setBusy(id);
    setError(null);
    try {
      await (joined ? api.leaveGroupSession(id) : api.joinGroupSession(id));
      query.refetch();
    } catch (e) {
      setError({ id, message: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="screen screen-narrow">
      <AppBar title={t("groups", "title")} fallback="/lessons" />
      <div className="content content-tight">
        <p className="t-body muted">{t("groups", "lead")}</p>
        <Loader query={query}>
          {(list) =>
            list.length === 0 ? (
              <Empty icon="groups">{t("groups", "empty")}</Empty>
            ) : (
              <div className="agenda">
                {list.map((g) => {
                  const full = g.seatsLeft <= 0 && !g.joined;
                  const when = splitDateLabel(g.date, locale);
                  return (
                    <div key={g.id} className={`agenda-row${g.joined ? " next" : ""}`}>
                      <div className="agenda-main">
                        {when ? (
                          <span className="date-badge" aria-hidden="true">
                            <span className="t-micro">{when.weekday}</span>
                            <span className="t-title num">{when.day}</span>
                          </span>
                        ) : (
                          <span className="tile c-tertiary">
                            <Icon name="groups" size={22} />
                          </span>
                        )}
                        <span className="grow stack-sm gap-2xs">
                          <span className="row">
                            <span className="t-subheading clamp1">{g.topic}</span>
                            {g.joined ? <Chip label={t("groups", "joined")} tone="tertiary" icon="check" /> : full ? <Chip label={t("groups", "full")} /> : null}
                          </span>
                          <span className="t-label muted clamp1">
                            {g.teacher} · {g.duration} {t("groups", "minutes")}
                          </span>
                          <span className="row-wrap gap-sm t-label">
                            <span className="row gap-xs">
                              <Icon name="schedule" size={15} color="var(--primary)" />
                              <span className="semibold">{when ? g.time : `${g.date} · ${g.time}`}</span>
                              <span className="t-caption muted">({g.tz})</span>
                            </span>
                            <span className="row gap-xs t-caption muted">
                              <Icon name="event-seat" size={15} />
                              {fill(t("groups", "seats"), { n: g.seatsLeft })}
                            </span>
                          </span>
                          {error?.id === g.id ? <span className="error-text" role="alert">{error.message}</span> : null}
                        </span>
                      </div>
                      <div className="agenda-actions">
                        <Button
                          variant="link"
                          className={g.joined ? "quiet" : undefined}
                          label={g.joined ? t("groups", "leave") : t("groups", "join")}
                          disabled={full}
                          busy={busy === g.id}
                          onClick={() => toggle(g.id, g.joined)}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          }
        </Loader>
      </div>
    </div>
  );
}
