import { ago, dateTime, DESTINATION, formatXaf, PACKAGE, label } from "../format";
import { Link } from "../router";
import { useStore } from "../store";
import { PaymentActions, PayoutActions } from "../actions";
import { DetailHead, Empty, Facts, NotFound, Person, RowLink, StatusPill, Timeline, type Step } from "../ui";

export function PayoutDetail({ params }: { params: Record<string, string> }) {
  const { state } = useStore();
  const p = state.payouts.find((x) => x.id === params.id);
  if (!p) return <NotFound what="payout" back="/money" backLabel="Payouts & payments" />;

  const others = state.payouts
    .filter((x) => x.teacherId === p.teacherId && x.id !== p.id)
    .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
  const early = state.audit.filter((a) => a.target === p.id && a.action === "payout.sent");

  const steps: Step[] = [{ at: p.requestedAt, tone: "info", label: "Requested by the teacher" }];
  if (p.status === "requested") steps.push({ tone: "warn", label: "Waiting for Friday's run" });
  for (const r of [...early].reverse()) steps.push({ at: r.at, tone: "info", label: `Sent early by ${r.actor}` });
  if (p.status === "failed") steps.push({ tone: "bad", label: "Failed · the amount is back in their balance", note: p.error });
  if (p.status === "processing" || p.status === "paid") steps.push({ at: p.sentAt, tone: "info", label: "Sent to Fapshi" });
  if (p.status === "processing") steps.push({ tone: "warn", label: "Waiting for Fapshi to confirm" });
  if (p.status === "paid") steps.push({ at: p.sentAt, tone: "ok", label: "Paid" });

  return (
    <div className="page">
      <DetailHead
        back="/money?view=payouts"
        backLabel="Payouts & payments"
        eyebrow={`Teacher payout · ${p.id}`}
        title={formatXaf(p.amountXaf)}
        status={<StatusPill status={p.status} />}
      >
        <PayoutActions payout={p} size="big" />
      </DetailHead>

      <div className="detail-body">
        <section className="card col-scroll" aria-label="Payout">
          <Facts rows={[
            ["Teacher", <Person id={p.teacherId} />],
            ["Amount", formatXaf(p.amountXaf)],
            ["Sent to", `${label(DESTINATION, p.destination)} · ${p.maskedNumber}`],
            ["Requested", `${dateTime(p.requestedAt)} (${ago(p.requestedAt)})`],
            ["Sent", p.sentAt ? dateTime(p.sentAt) : "Not yet"],
            ["Fapshi ref", p.providerRef ? <code>{p.providerRef}</code> : "None yet"],
          ]} />
          {p.error && <p className="callout-bad"><b>Last error.</b> {p.error}</p>}
          <h2 className="sub">History</h2>
          <Timeline steps={steps} />
        </section>

        <section className="card table-card fill">
          <h2 className="card-pad">Other payouts to this teacher</h2>
          {others.length === 0 ? <Empty>None.</Empty> : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th scope="col">Payout</th><th scope="col" className="num">Amount</th><th scope="col">Requested</th><th scope="col">Status</th></tr></thead>
                <tbody>
                  {others.map((x) => (
                    <RowLink key={x.id} to={`/money/payouts/${x.id}`}>
                      <th scope="row"><Link to={`/money/payouts/${x.id}`} className="row-title">{x.id}</Link></th>
                      <td className="num">{formatXaf(x.amountXaf)}</td>
                      <td className="nowrap">{ago(x.requestedAt)}</td>
                      <td><StatusPill status={x.status} /></td>
                    </RowLink>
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

export function PaymentDetail({ params }: { params: Record<string, string> }) {
  const { state } = useStore();
  const p = state.payments.find((x) => x.id === params.id);
  if (!p) return <NotFound what="payment" back="/money?view=payments" backLabel="Payouts & payments" />;

  const others = state.payments
    .filter((x) => x.userId === p.userId && x.id !== p.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const steps: Step[] = [{ at: p.createdAt, tone: "info", label: "Checkout started on the website" }];
  if (p.status === "pending") steps.push({ tone: "warn", label: "Waiting for the payer to confirm on their phone" });
  if (p.status === "successful") steps.push({ at: p.settledAt, tone: "ok", label: `Paid · ${p.credits} Pass credit${p.credits > 1 ? "s" : ""} added` });
  if (p.status === "failed") steps.push({ at: p.settledAt, tone: "bad", label: "Failed at Fapshi · no credits added" });
  if (p.status === "expired") steps.push({ at: p.settledAt, tone: "quiet", label: "Expired before the payer confirmed" });

  return (
    <div className="page">
      <DetailHead
        back="/money?view=payments"
        backLabel="Payouts & payments"
        eyebrow={`Learner payment · ${p.id}`}
        title={`${label(PACKAGE, p.packageId)} · ${formatXaf(p.amountXaf)}`}
        status={<StatusPill status={p.status} />}
      >
        <PaymentActions payment={p} size="big" />
      </DetailHead>

      <div className="detail-body">
        <section className="card col-scroll" aria-label="Payment">
          <Facts rows={[
            ["Learner", <Person id={p.userId} />],
            ["Package", label(PACKAGE, p.packageId)],
            ["Amount", formatXaf(p.amountXaf)],
            ["Credits", p.status === "successful" ? `${p.credits} added` : `${p.credits} (not added)`],
            ["Paid from", p.payerPhone],
            ["Started", `${dateTime(p.createdAt)} (${ago(p.createdAt)})`],
            ["Fapshi ref", <code>{p.providerRef}</code>],
          ]} />
          <h2 className="sub">History</h2>
          <Timeline steps={steps} />
        </section>

        <section className="card table-card fill">
          <h2 className="card-pad">Other payments by this learner</h2>
          {others.length === 0 ? <Empty>None.</Empty> : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th scope="col">Payment</th><th scope="col">Package</th><th scope="col" className="num">Amount</th><th scope="col">Status</th></tr></thead>
                <tbody>
                  {others.map((x) => (
                    <RowLink key={x.id} to={`/money/payments/${x.id}`}>
                      <th scope="row"><Link to={`/money/payments/${x.id}`} className="row-title">{x.id}</Link><span className="muted small block">{ago(x.createdAt)}</span></th>
                      <td>{label(PACKAGE, x.packageId)}</td>
                      <td className="num">{formatXaf(x.amountXaf)}</td>
                      <td><StatusPill status={x.status} /></td>
                    </RowLink>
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
