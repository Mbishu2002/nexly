import { useState } from "react";
import { longDate } from "@shared/dates";
import { errorText } from "@shared/errors";
import { AppBar, Button, Empty, ErrorNote, Loader, Status } from "../components/ui";
import { useQuery } from "../lib/hooks";
import { formatXaf, useI18n } from "../lib/i18n";
import { useWebT } from "../lib/webStrings";
import { passApi, type PaymentRow } from "./api";
import { usePassT } from "./strings";

/** Everything the account has bought, with a receipt for each payment. */
export default function History() {
  const { locale } = useI18n();
  const p = usePassT();
  const w = useWebT();
  const query = useQuery((o) => passApi.payments(o.locale));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The tab opens inside the click so pop-up blockers allow it.
  const receipt = async (id: string) => {
    setBusy(id);
    setError(null);
    const tab = window.open("", "_blank");
    try {
      const { url } = await passApi.receipt(id, locale);
      if (tab) tab.location.href = url;
      else location.assign(url);
    } catch (e) {
      tab?.close();
      setError(errorText(e, locale));
    } finally {
      setBusy(null);
    }
  };

  const action = (row: PaymentRow) =>
    row.status === "successful" ? (
      <Button variant="link" busy={busy === row.id} label={p("receipt")} onClick={() => receipt(row.id)} />
    ) : row.status === "pending" ? (
      <Button variant="link" label={p("check")} to={`/checkout/return?payment=${encodeURIComponent(row.id)}`} />
    ) : null;

  return (
    <div className="screen screen-narrow">
      <AppBar title="" fallback="/profile" />
      <div className="content content-tight">
        <h1 className="t-title">{w("purchases")}</h1>
        {error ? <ErrorNote>{error}</ErrorNote> : null}
        <Loader query={query}>
          {(rows) =>
            rows.length === 0 ? (
              <>
                <Empty icon="receipt-long">{p("noPurchases")}</Empty>
                <div className="center">
                  <Button variant="link" label={p("seePackages")} to="/pass" />
                </div>
              </>
            ) : (
              <div>
                {rows.map((r) => (
                  <div key={r.id} className="money-row">
                    <span className="grow">
                      <span className="t-subheading block">{r.credits === 1 ? p("trialName") : p("packName", { n: r.credits })}</span>
                      <span className="t-label muted block">
                        {longDate(r.date, locale)} · <span className="num">{formatXaf(r.amountXaf, locale)}</span>
                      </span>
                      {r.status === "successful" ? null : (
                        <Status
                          tone={r.status === "pending" ? "soon" : "neutral"}
                          label={p(r.status === "pending" ? "statusPending" : r.status === "expired" ? "statusExpired" : "statusFailed")}
                        />
                      )}
                    </span>
                    {action(r)}
                  </div>
                ))}
              </div>
            )
          }
        </Loader>
      </div>
    </div>
  );
}
