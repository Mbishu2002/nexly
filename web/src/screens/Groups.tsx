import { useState } from "react";
import { zoneLabel } from "@shared/dates";
import { errorText } from "@shared/errors";
import { AppBar, Button, Callout, ConfirmDialog, DateBadge, Empty, Loader, Status } from "../components/ui";
import { api, ApiError, type GroupSession } from "../lib/api";
import { useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { Link } from "../lib/router";
import { useWebT } from "../lib/webStrings";

/* Small-group classes. Joining spends one Pass credit (checked server-side). */
export default function Groups() {
  const { t, fill, locale } = useI18n();
  const w = useWebT();
  const query = useQuery((o) => api.listGroupSessions(o));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ id: string; message: string; broke: boolean } | null>(null);
  const [leaving, setLeaving] = useState<GroupSession | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const run = async (g: GroupSession, action: () => Promise<string | null>) => {
    setBusy(g.id);
    setError(null);
    setNotice(null);
    try {
      setNotice(await action());
      setLeaving(null);
      query.refetch();
    } catch (e) {
      setError({ id: g.id, message: errorText(e, locale), broke: e instanceof ApiError && e.status === 402 });
    } finally {
      setBusy(null);
    }
  };
  const join = (g: GroupSession) => run(g, async () => (await api.joinGroupSession(g.id), null));
  const leave = (g: GroupSession) =>
    run(g, async () => {
      const { refunded } = await api.leaveGroupSession(g.id);
      return refunded ? `${t("groups", "left")} ${t("groups", "leaveFree")}` : t("groups", "left");
    });

  return (
    <div className="screen">
      <AppBar title={t("groups", "title")} fallback="/lessons" />
      <div className="content content-tight">
        <p className="t-body muted measure">{t("groups", "lead")}</p>
        {notice ? (
          <Callout icon="check-circle" tone="good">
            {notice}
          </Callout>
        ) : null}
        <Loader query={query}>
          {(list) =>
            list.length === 0 ? (
              <Empty icon="groups">{t("groups", "empty")}</Empty>
            ) : (
              <>
                <div className="group-list">
                  {list.map((g) => {
                    const full = g.seatsLeft <= 0 && !g.joined;
                    return (
                      <div key={g.id} className="group-row">
                        <DateBadge iso={g.date} strong={g.joined} />
                        <div className="gr-main">
                          <Link to={`/groups/${g.id}`} className="plain-link t-subheading block">
                            {g.topic}
                          </Link>
                          <span className="t-label muted block">{g.teacher}</span>
                        </div>
                        <span className="gr-time t-label">
                          <strong className="num">{g.time}</strong> <span className="muted">· {g.duration} min</span>
                        </span>
                        <span className="gr-seats t-label muted">
                          {g.joined ? (
                            <Status label={t("groups", "joined")} />
                          ) : full ? (
                            t("groups", "full")
                          ) : g.seatsLeft === 1 ? (
                            t("groups", "oneSeat")
                          ) : (
                            fill(t("groups", "seatsLeft"), { n: g.seatsLeft })
                          )}
                        </span>
                        <span className="gr-action">
                          {full ? null : (
                            <Button
                              variant="link"
                              className={g.joined ? "quiet" : undefined}
                              label={g.joined ? t("groups", "leave") : t("groups", "join")}
                              busy={busy === g.id}
                              onClick={() => (g.joined ? setLeaving(g) : join(g))}
                            />
                          )}
                        </span>
                        {error?.id === g.id && !leaving ? (
                          <span className="gr-error error-text" role="alert">
                            {error.message} {error.broke ? <Link to="/pass?next=/groups">{w("getPass")}</Link> : null}
                          </span>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
                <p className="t-label muted">{fill(t("groups", "times"), { tz: zoneLabel(list[0].tz) })}</p>
              </>
            )
          }
        </Loader>
      </div>
      <ConfirmDialog
        open={leaving !== null}
        title={t("groups", "leaveTitle")}
        body={t("groups", leaving?.refundable === false ? "leaveLate" : "leaveFree")}
        confirm={t("groups", "leaveYes")}
        keep={t("groups", "stay")}
        busy={busy !== null}
        error={leaving && error ? error.message : null}
        onClose={() => setLeaving(null)}
        onConfirm={() => leaving && leave(leaving)}
      />
    </div>
  );
}
