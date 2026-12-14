import { useMemo } from "react";
import { IntakeChart, type DayCount } from "../chart";
import { formatXaf, hoursSince, queueTitle, sla, SLA_HOURS, subjectUserId } from "../format";
import { Link } from "../router";
import { useStore } from "../store";
import { Person, Pill } from "../ui";

const DAY = 86_400_000;

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function Overview() {
  const { state } = useStore();
  const now = Date.now();

  const open = state.queue
    .filter((q) => q.status === "open")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const overdue = open.filter((q) => sla(q, now).tone === "bad");
  const responseHours = median(
    state.queue
      .filter((q) => q.resolvedAt && hoursSince(q.resolvedAt, now) <= 24 * 7)
      .map((q) => (Date.parse(q.resolvedAt!) - Date.parse(q.createdAt)) / 3_600_000),
  );
  const pendingApps = state.applications.filter((a) => a.status === "pending").length;
  const payoutsDue = state.payouts
    .filter((p) => p.status === "requested" || p.status === "failed")
    .reduce((s, p) => s + p.amountXaf, 0);
  const sales = state.payments
    .filter((p) => p.status === "successful" && hoursSince(p.createdAt, now) <= 24 * 7)
    .reduce((s, p) => s + p.amountXaf, 0);

  const days: DayCount[] = useMemo(() => {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const out: DayCount[] = [];
    for (let i = 13; i >= 0; i--) {
      const from = start.getTime() - i * DAY;
      const inDay = state.queue.filter((q) => {
        const t = Date.parse(q.createdAt);
        return t >= from && t < from + DAY;
      });
      out.push({
        date: new Date(from),
        reports: inDay.filter((q) => q.kind === "report").length,
        flags: inDay.filter((q) => q.kind === "flag").length,
      });
    }
    return out;
  }, [state.queue, now]);

  return (
    <div className="page page-scroll">
      <section className="hero-band">
        <div className="ndop" aria-hidden="true" />
        <div className="hero-band-inner">
          <p className="eyebrow">Trust &amp; safety</p>
          <h1>
            {open.length} open in the queue
            {overdue.length > 0 && <>, {overdue.length} past the {SLA_HOURS} h promise</>}
          </h1>
          <p className="lead">
            The app tells every reporter we act within {SLA_HOURS} hours. Oldest first.
          </p>
          <Link to="/queue" className="btn btn-primary">Open the queue</Link>
        </div>
      </section>

      <section className="tiles" aria-label="Key figures">
        <Tile label="Open items" value={String(open.length)}
          sub={open[0] ? `Oldest ${Math.round(hoursSince(open[0].createdAt, now))} h` : "Nothing waiting"} />
        <Tile label={`Past ${SLA_HOURS} h`} value={String(overdue.length)}
          sub={overdue.length ? <Pill tone="bad">Overdue</Pill> : <Pill tone="ok">On time</Pill>} />
        <Tile label="Median response, 7 days" value={responseHours === null ? "–" : `${responseHours.toFixed(1)} h`}
          sub={`Target ${SLA_HOURS} h`} />
        <Tile label="Teacher applications" value={String(pendingApps)} sub="Waiting for review" />
        <Tile label="Payouts this Friday" value={formatXaf(payoutsDue)} sub="Requested and failed" />
        <Tile label="Pass sales, 7 days" value={formatXaf(sales)} sub="Successful payments" />
      </section>

      <div className="grid-2">
        <section className="card chart-card">
          <h2>Queue intake, last 14 days</h2>
          <p className="muted small">Reports from people and flags from the classifier, by the day they came in.</p>
          <IntakeChart days={days} />
        </section>

        <section className="card list-card">
          <h2>Oldest open</h2>
          {open.length === 0 ? (
            <p className="muted">The queue is empty.</p>
          ) : (
            <ul className="list scroll">
              {open.map((q) => {
                const s = sla(q, now);
                return (
                  <li key={q.id}>
                    <Link to={`/queue/${q.id}`} className="list-row">
                      <span className="list-main">
                        <b>{queueTitle(q)}</b>
                        <span className="muted small">{q.kind === "report" ? "Report" : "Flag"} · {q.id}</span>
                      </span>
                      <Pill tone={s.tone}>{s.label}</Pill>
                    </Link>
                    <div className="list-sub"><Person id={subjectUserId(q)} /></div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub: React.ReactNode }) {
  return (
    <div className="tile">
      <span className="tile-label">{label}</span>
      <b className="tile-value">{value}</b>
      <span className="tile-sub">{sub}</span>
    </div>
  );
}
