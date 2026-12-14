import { useState } from "react";
import { AppBar, Button, Card, Chip, Empty, Icon, Loader } from "../components/ui";
import { api } from "../lib/api";
import { useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";

/* Small-group classes. Joining spends one Pass credit (checked server-side). */
export default function Groups() {
  const { t, fill } = useI18n();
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
    <div className="screen">
      <AppBar title={t("groups", "title")} fallback="/lessons" />
      <div className="content content-tight">
        <p className="t-body muted">{t("groups", "lead")}</p>
        <Loader query={query}>
          {(list) =>
            list.length === 0 ? (
              <Empty icon="groups">{t("groups", "empty")}</Empty>
            ) : (
              <div className="grid grid-2">
                {list.map((g) => {
                  const full = g.seatsLeft <= 0 && !g.joined;
                  return (
                    <Card key={g.id} className="stack">
                      <div className="row" style={{ gap: 12 }}>
                        <span className="tile" style={{ color: "var(--tertiary)" }}>
                          <Icon name="groups" size={22} />
                        </span>
                        <span className="grow">
                          <span className="t-subheading clamp2" style={{ display: "block" }}>{g.topic}</span>
                          <span className="t-label muted">
                            {g.teacher} · {g.duration} {t("groups", "minutes")}
                          </span>
                        </span>
                        {g.joined ? <Chip label={t("groups", "joined")} tone="tertiary" icon="check" /> : full ? <Chip label={t("groups", "full")} /> : null}
                      </div>
                      <div className="band band-primary t-label">
                        <Icon name="event" size={16} color="var(--primary)" />
                        <strong>
                          {g.date} · {g.time}
                        </strong>
                        <span className="t-caption muted grow">({g.tz})</span>
                        <span className="t-micro muted">{fill(t("groups", "seats"), { n: g.seatsLeft })}</span>
                      </div>
                      {error?.id === g.id ? <p className="error-text" role="alert">{error.message}</p> : null}
                      <Button
                        full
                        variant={g.joined ? "outlined" : "filled"}
                        icon={g.joined ? "logout" : "add"}
                        label={g.joined ? t("groups", "leave") : t("groups", "join")}
                        disabled={full}
                        busy={busy === g.id}
                        onClick={() => toggle(g.id, g.joined)}
                      />
                    </Card>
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
