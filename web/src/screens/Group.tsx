import { useState } from "react";
import { shortDate, zoneLabel } from "@shared/dates";
import { errorText } from "@shared/errors";
import { AppBar, Avatar, Button, Callout, ConfirmDialog, ErrorNote, Loader, Row, Section, Status } from "../components/ui";
import { api, ApiError, type GroupSessionDetail } from "../lib/api";
import { useQuery, useWide } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { navigate } from "../lib/router";
import type { ScreenProps } from "../lib/screen";
import { useWebT } from "../lib/webStrings";

/* One group session: join or leave it; its teacher opens or cancels it. */
export default function Group({ params }: ScreenProps) {
  const query = useQuery((o) => api.getGroupSession(params.id, o), [params.id]);
  return (
    <div className="screen">
      <AppBar title="" fallback="/groups" />
      <Loader query={query} skeleton="detail" page>
        {(g) => <Body key={g.id} group={g} onChange={query.refetch} />}
      </Loader>
    </div>
  );
}

function Body({ group: g, onChange }: { group: GroupSessionDetail; onChange: () => void }) {
  const { t, fill, locale } = useI18n();
  const w = useWebT();
  const wide = useWide();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; broke: boolean } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      setAsking(false);
    } catch (e) {
      setError({ text: errorText(e, locale), broke: e instanceof ApiError && e.status === 402 });
    } finally {
      setBusy(false);
    }
  };
  const join = () =>
    run(async () => {
      await api.joinGroupSession(g.id);
      setNotice(t("groups", "joinedNotice"));
      onChange();
    });
  const leave = () =>
    run(async () => {
      if (g.mine) {
        await api.cancelGroup(g.id);
        navigate("/schedule", { replace: true });
        return;
      }
      const { refunded } = await api.leaveGroupSession(g.id);
      setNotice(refunded ? `${t("groups", "left")} ${t("groups", "leaveFree")}` : t("groups", "left"));
      onChange();
    });

  const open = g.status === "confirmed" || g.status === "pending";
  const full = g.seatsLeft <= 0 && !g.joined;
  const going = g.joined || g.mine;
  const seats = full ? t("groups", "full") : g.seatsLeft === 1 ? t("groups", "oneSeat") : fill(t("groups", "seatsLeft"), { n: g.seatsLeft });

  return (
    <div className="content">
      <div className="split">
        <div className="sections">
          <header className="stack">
            <h1 className="t-title">{g.topic}</h1>
            <p className="t-body">
              <strong>
                {shortDate(g.date, locale)}, <span className="num">{g.time}</span>
              </strong>{" "}
              <span className="muted">
                · {g.duration} min · {zoneLabel(g.tz)}
              </span>
            </p>
            {g.status === "over" ? <Status tone="neutral" label={t("groups", "over")} /> : g.status === "cancelled" ? <Status tone="neutral" label={t("groups", "cancelled")} /> : g.joined ? <Status label={t("groups", "joined")} /> : null}
            {g.mine ? null : (
              <Row to={`/teacher/${g.teacherId}`} lead={<Avatar name={g.teacher} uri={g.avatar ?? undefined} size={56} />} title={g.teacher} meta={g.teacherHeadline} />
            )}
            <div className="stack-sm items-start">
              {going && g.joinable ? (
                <Button full={!wide} icon="videocam" label={t("lessonDetail", "join")} to={`/classroom/${g.id}`} />
              ) : going && open ? (
                <p className="t-label muted">{t("lessonDetail", "notYet")}</p>
              ) : open && !full ? (
                <>
                  <Button full={!wide} busy={busy} label={t("groups", "joinCta")} onClick={join} />
                  <p className="t-label muted">{t("booking", "oneCredit")}</p>
                </>
              ) : null}
            </div>
            {error && !asking ? (
              <ErrorNote>
                {error.text} {error.broke ? <Button variant="link" label={w("getPass")} to={`/pass?next=${encodeURIComponent(`/groups/${g.id}`)}`} /> : null}
              </ErrorNote>
            ) : null}
            {notice ? (
              <Callout icon="check-circle" tone="good">
                {notice}
              </Callout>
            ) : null}
          </header>

          {g.description ? (
            <Section title={t("groups", "aboutTitle")}>
              <p className="t-body measure">{g.description}</p>
            </Section>
          ) : null}
          {g.people.length ? (
            <Section title={t("groups", "peopleTitle")}>
              <p className="t-body">{g.people.join(", ")}</p>
            </Section>
          ) : null}
        </div>

        <aside className="aside-sticky">
          <Section title={t("lessonDetail", "details")}>
            <dl className="facts">
              {[
                [t("lessons", "languageLabel"), g.language],
                [t("lessonDetail", "level"), g.level],
                [t("groups", "seatsLabel"), open ? seats : `${g.booked}/${g.capacity}`],
              ]
                .filter(([, v]) => v)
                .map(([label, value]) => (
                  <div key={label}>
                    <dt className="t-label muted">{label}</dt>
                    <dd className="t-label semibold">{value}</dd>
                  </div>
                ))}
            </dl>
          </Section>
          {going && open ? (
            <Button
              variant="link"
              className={`self-start ${g.mine ? "danger" : "quiet"}`}
              label={t("groups", g.mine ? "cancelSession" : "leaveYes")}
              onClick={() => {
                setError(null);
                setAsking(true);
              }}
            />
          ) : null}
        </aside>
      </div>

      <ConfirmDialog
        open={asking}
        title={t("groups", g.mine ? "cancelTitle" : "leaveTitle")}
        body={t("groups", g.mine ? "cancelBody" : g.refundable ? "leaveFree" : "leaveLate")}
        confirm={t("groups", g.mine ? "cancelSession" : "leaveYes")}
        keep={t("groups", g.mine ? "keepSession" : "stay")}
        busy={busy}
        error={asking ? error?.text : null}
        onClose={() => setAsking(false)}
        onConfirm={leave}
      />
    </div>
  );
}
