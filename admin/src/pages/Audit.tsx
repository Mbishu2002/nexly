import { ACTION, dateTime, queueTitle } from "../format";
import { Link, useQueryState } from "../router";
import { useStore } from "../store";
import type { AdminState } from "../types";
import { Empty, PageHead, usePaged } from "../ui";

/** Where an audit entry's target lives, and what to call it. */
function targetOf(state: AdminState, id: string): { to: string; label: string } | null {
  const q = state.queue.find((x) => x.id === id);
  if (q) return { to: `/queue/${id}`, label: `${queueTitle(q)} · ${id}` };
  const u = state.users.find((x) => x.id === id);
  if (u) return { to: `/users/${id}`, label: u.name };
  const a = state.applications.find((x) => x.id === id);
  if (a) return { to: `/teachers/${id}`, label: `Application of ${state.users.find((x) => x.id === a.userId)?.name ?? "a deleted account"}` };
  if (state.payouts.some((x) => x.id === id)) return { to: `/money/payouts/${id}`, label: `Payout ${id}` };
  if (state.payments.some((x) => x.id === id)) return { to: `/money/payments/${id}`, label: `Payment ${id}` };
  return null;
}

export function Audit() {
  const { state } = useStore();
  const actors = [...new Set(state.audit.map((a) => a.actor))].sort();
  const [actor, setActor] = useQueryState<string>("actor", "all");
  const rows = state.audit.filter((a) => actor === "all" || a.actor === actor);
  const { rows: page, pager } = usePaged(rows, actor);

  return (
    <div className="page">
      <PageHead title="Audit trail" lead="Who did what, and why. Entries are never edited or removed." />
      <div className="toolbar">
        <div className="chips" role="group" aria-label="Admin">
          {["all", ...actors].map((a) => (
            <button key={a} type="button" className={`chip${actor === a ? " on" : ""}`} aria-pressed={actor === a} onClick={() => setActor(a)}>
              {a === "all" ? "Everyone" : a}
            </button>
          ))}
        </div>
      </div>
      <div className="card table-card fill">
        {rows.length === 0 ? (
          <Empty>No entries.</Empty>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Who</th>
                  <th scope="col">What</th>
                  <th scope="col">On</th>
                  <th scope="col">Note</th>
                </tr>
              </thead>
              <tbody>
                {page.map((a) => {
                  const t = targetOf(state, a.target);
                  return (
                    <tr key={a.id}>
                      <td className="nowrap">{dateTime(a.at)}</td>
                      <td className="nowrap">{a.actor}</td>
                      <td>{ACTION[a.action] ?? a.action}</td>
                      <td>{t ? <Link to={t.to} className="row-title">{t.label}</Link> : <code>{a.target}</code>}</td>
                      <td className="muted">{a.note || "–"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {pager}
      </div>
    </div>
  );
}
