import { ago, dateTime, DESTINATION, formatXaf, PACKAGE, label } from "../format";
import { Link, useQueryState } from "../router";
import { useStore } from "../store";
import { PaymentActions, PayoutActions, RunPayoutsButton } from "../actions";
import { PageHead, Person, RowLink, StatusPill, Tabs, usePaged } from "../ui";

type View = "payouts" | "payments";

export function Money() {
  const { state } = useStore();
  const [view, setView] = useQueryState<View>("view", "payouts");

  const payouts = [...state.payouts].sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
  const payments = [...state.payments].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const due = state.payouts.filter((p) => p.status === "requested" || p.status === "failed");
  const failed = state.payouts.filter((p) => p.status === "failed").length;
  const ok = state.payments.filter((p) => p.status === "successful");
  const po = usePaged(payouts, "payouts");
  const pa = usePaged(payments, "payments");

  return (
    <div className="page">
      <PageHead
        title="Payouts & payments"
        lead="Teachers are paid every Friday through the Fapshi payout service. Learners buy Pass credits on the website."
      >
        <RunPayoutsButton />
      </PageHead>

      <section className="tiles" aria-label="Totals">
        <div className="tile"><span className="tile-label">Due on Friday</span><b className="tile-value">{formatXaf(due.reduce((s, p) => s + p.amountXaf, 0))}</b><span className="tile-sub">{due.length} payouts</span></div>
        <div className="tile"><span className="tile-label">Failed payouts</span><b className="tile-value">{failed}</b><span className="tile-sub">The money is back in their balance</span></div>
        <div className="tile"><span className="tile-label">Pass sales</span><b className="tile-value">{formatXaf(ok.reduce((s, p) => s + p.amountXaf, 0))}</b><span className="tile-sub">{ok.reduce((s, p) => s + p.credits, 0)} credits sold</span></div>
      </section>

      <div className="toolbar">
        <Tabs label="Ledger" value={view} onChange={setView} options={[
          { id: "payouts", label: "Teacher payouts", count: payouts.length },
          { id: "payments", label: "Learner payments", count: payments.length },
        ]} />
      </div>

      <div className="card table-card fill">
        <div className="table-wrap">
          {view === "payouts" ? (
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Payout</th>
                  <th scope="col">Teacher</th>
                  <th scope="col" className="num">Amount</th>
                  <th scope="col">To</th>
                  <th scope="col">Requested</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="sr">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {po.rows.map((p) => (
                  <RowLink key={p.id} to={`/money/payouts/${p.id}`}>
                    <th scope="row"><Link to={`/money/payouts/${p.id}`} className="row-title">{p.id}</Link></th>
                    <td><Person id={p.teacherId} /></td>
                    <td className="num">{formatXaf(p.amountXaf)}</td>
                    <td className="nowrap">{label(DESTINATION, p.destination)} <span className="muted small">{p.maskedNumber}</span></td>
                    <td className="nowrap" title={dateTime(p.requestedAt)}>{ago(p.requestedAt)}</td>
                    <td><StatusPill status={p.status} /></td>
                    <td className="actions-cell"><PayoutActions payout={p} /></td>
                  </RowLink>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Payment</th>
                  <th scope="col">Learner</th>
                  <th scope="col">Package</th>
                  <th scope="col" className="num">Amount</th>
                  <th scope="col">When</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="sr">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {pa.rows.map((p) => (
                  <RowLink key={p.id} to={`/money/payments/${p.id}`}>
                    <th scope="row"><Link to={`/money/payments/${p.id}`} className="row-title">{p.id}</Link></th>
                    <td><Person id={p.userId} /></td>
                    <td>{label(PACKAGE, p.packageId)}</td>
                    <td className="num">{formatXaf(p.amountXaf)}</td>
                    <td className="nowrap" title={dateTime(p.createdAt)}>{ago(p.createdAt)}</td>
                    <td><StatusPill status={p.status} /></td>
                    <td className="actions-cell"><PaymentActions payment={p} /></td>
                  </RowLink>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {view === "payouts" ? po.pager : pa.pager}
      </div>
    </div>
  );
}
