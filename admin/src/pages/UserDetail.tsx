import { useState } from "react";
import { ACTION, ago, dateTime, DESTINATION, formatXaf, PACKAGE, queueTitle, subjectUserId, label } from "../format";
import { Link } from "../router";
import { useStore } from "../store";
import type { AdminUser } from "../types";
import { Avatar, DetailHead, Empty, Facts, NotFound, Pill, RowLink, StatusPill, Tabs } from "../ui";
import { ROLE } from "./Users";

type View = "about" | "filed" | "money" | "application" | "history";

export function UserDetail({ params }: { params: Record<string, string> }) {
  const { state } = useStore();
  const user = state.users.find((u) => u.id === params.id);
  const [view, setView] = useState<View>("about");
  if (!user) return <NotFound what="user" back="/users" backLabel="Users" />;

  const about = state.queue.filter((q) => subjectUserId(q) === user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const filed = state.queue.filter((q) => q.kind === "report" && q.reporterId === user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const payments = state.payments.filter((p) => p.userId === user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const payouts = state.payouts.filter((p) => p.teacherId === user.id).sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
  const application = state.applications.find((a) => a.userId === user.id);
  const appIds = new Set(state.applications.filter((a) => a.userId === user.id).map((a) => a.id));
  const queueIds = new Set(about.map((q) => q.id));
  const history = state.audit.filter((a) => a.target === user.id || appIds.has(a.target) || queueIds.has(a.target));
  const isTeacher = user.role === "teacher";
  const moneyCount = isTeacher ? payouts.length : payments.length;
  const spent = payments.filter((p) => p.status === "successful").reduce((s, p) => s + p.amountXaf, 0);
  const earned = payouts.filter((p) => p.status === "paid").reduce((s, p) => s + p.amountXaf, 0);

  return (
    <div className="page">
      <DetailHead
        back="/users"
        backLabel="Users"
        eyebrow={`${ROLE[user.role]} · ${user.id}`}
        title={<span className="person"><Avatar name={user.name} size="lg" />{user.name}</span>}
        status={user.suspended ? <Pill tone="bad">Suspended</Pill> : <Pill tone="ok">Active</Pill>}
      />

      <div className="detail-body detail-body-narrow">
        <section className="card col-scroll" aria-label="Profile">
          <div className="mini-tiles">
            <div><b>{user.lessons}</b><span>lessons</span></div>
            <div><b>{about.filter((q) => q.status === "actioned").length}</b><span>actioned items</span></div>
            <div><b>{isTeacher ? formatXaf(earned) : formatXaf(spent)}</b><span>{isTeacher ? "paid out" : "spent"}</span></div>
          </div>
          <Facts rows={[
            ["Email", user.email],
            ["Role", ROLE[user.role]],
            ["City", user.city],
            ["Joined", dateTime(user.joinedAt)],
            ["Open items", String(about.filter((q) => q.status === "open").length)],
          ]} />
          {user.suspended && <p className="callout-bad"><b>Suspended.</b> {user.suspendedNote}</p>}
          <SuspendForm user={user} />
        </section>

        <section className="card table-card fill">
          <div className="card-pad">
            <Tabs
              label="Records"
              value={view}
              onChange={setView}
              options={[
                { id: "about", label: "Items about them", count: about.length },
                { id: "filed", label: "Reports they filed", count: filed.length },
                { id: "money", label: isTeacher ? "Payouts" : "Payments", count: moneyCount },
                ...(application ? [{ id: "application" as const, label: "Application" }] : []),
                { id: "history", label: "History", count: history.length },
              ]}
            />
          </div>

          {view === "about" || view === "filed" ? (
            (view === "about" ? about : filed).length === 0 ? <Empty>None.</Empty> : (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th scope="col">Item</th><th scope="col">Received</th><th scope="col">Status</th></tr></thead>
                  <tbody>
                    {(view === "about" ? about : filed).map((q) => (
                      <RowLink key={q.id} to={`/queue/${q.id}`}>
                        <th scope="row"><Link to={`/queue/${q.id}`} className="row-title">{queueTitle(q)}</Link><span className="muted small block">{q.kind === "report" ? "Report" : "Flag"} · {q.id}</span></th>
                        <td className="nowrap">{ago(q.createdAt)}</td>
                        <td><StatusPill status={q.status} /></td>
                      </RowLink>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : view === "money" ? (
            moneyCount === 0 ? <Empty>None.</Empty> : (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th scope="col">{isTeacher ? "Payout" : "Payment"}</th><th scope="col" className="num">Amount</th><th scope="col">When</th><th scope="col">Status</th></tr></thead>
                  <tbody>
                    {isTeacher
                      ? payouts.map((p) => (
                          <RowLink key={p.id} to={`/money/payouts/${p.id}`}>
                            <th scope="row"><Link to={`/money/payouts/${p.id}`} className="row-title">{p.id}</Link><span className="muted small block">{label(DESTINATION, p.destination)}</span></th>
                            <td className="num">{formatXaf(p.amountXaf)}</td>
                            <td className="nowrap">{ago(p.requestedAt)}</td>
                            <td><StatusPill status={p.status} /></td>
                          </RowLink>
                        ))
                      : payments.map((p) => (
                          <RowLink key={p.id} to={`/money/payments/${p.id}`}>
                            <th scope="row"><Link to={`/money/payments/${p.id}`} className="row-title">{p.id}</Link><span className="muted small block">{label(PACKAGE, p.packageId)}</span></th>
                            <td className="num">{formatXaf(p.amountXaf)}</td>
                            <td className="nowrap">{ago(p.createdAt)}</td>
                            <td><StatusPill status={p.status} /></td>
                          </RowLink>
                        ))}
                  </tbody>
                </table>
              </div>
            )
          ) : view === "application" && application ? (
            <div className="card-pad col-scroll">
              <p>Applied {ago(application.submittedAt)} to teach {application.languages.join(", ")}.</p>
              <p className="row-gap"><StatusPill status={application.status} /></p>
              <Link to={`/teachers/${application.id}`} className="btn btn-line btn-small">Open the application</Link>
            </div>
          ) : history.length === 0 ? <Empty>No admin actions yet.</Empty> : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th scope="col">When</th><th scope="col">Who</th><th scope="col">What</th><th scope="col">Note</th></tr></thead>
                <tbody>
                  {history.map((a) => (
                    <tr key={a.id}>
                      <td className="nowrap">{dateTime(a.at)}</td>
                      <td className="nowrap">{a.actor}</td>
                      <td>{ACTION[a.action] ?? a.action}</td>
                      <td className="muted">{a.note || "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function SuspendForm({ user }: { user: AdminUser }) {
  const { actions } = useStore();
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const toggle = () => {
    if (note.trim().length < 5) {
      setError("Say why: the note goes in the audit trail.");
      return;
    }
    actions.suspend(user.id, !user.suspended, note.trim()).then(() => setNote(""), (e) => setError(e.message));
  };
  return (
    <form className="resolve" onSubmit={(e) => { e.preventDefault(); toggle(); }}>
      <label htmlFor="unote" className="label">{user.suspended ? "Why reinstate them?" : "Why suspend them?"}</label>
      <textarea id="unote" rows={3} value={note} onChange={(e) => { setNote(e.target.value); setError(""); }} />
      {error && <p className="error">{error}</p>}
      <div className="actions">
        <button type="submit" className={user.suspended ? "btn btn-ink" : "btn btn-danger"}>
          {user.suspended ? "Reinstate" : "Suspend"}
        </button>
      </div>
    </form>
  );
}
