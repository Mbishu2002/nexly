import { useEffect, useState } from "react";
import { Button, ErrorNote, Icon } from "../components/ui";
import { ApiError } from "../lib/api";
import { useI18n } from "../lib/i18n";
import type { ScreenProps } from "../lib/screen";
import { passApi, type PaymentStatus } from "./api";
import { usePassT } from "./strings";

const FINAL = new Set(["successful", "failed", "expired"]);
const POLL_MS = 3000;
// After this long still pending, say so; the webhook will still credit later.
const SLOW_AFTER_MS = 3 * 60 * 1000;

/** Where Fapshi sends the payer back. Polls until the payment settles. */
export default function Return({ query }: ScreenProps) {
  const { locale } = useI18n();
  const p = usePassT();
  const paymentId = query.get("payment");
  const [status, setStatus] = useState<PaymentStatus | null>(null);
  const [missing, setMissing] = useState(!paymentId);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!paymentId) return;
    let stopped = false;
    let timer: number | undefined;
    const started = Date.now();
    const tick = async () => {
      try {
        const s = await passApi.paymentStatus(paymentId, locale);
        if (stopped) return;
        setStatus(s);
        if (FINAL.has(s.status)) return;
      } catch (e) {
        if (stopped) return;
        if (e instanceof ApiError && e.status === 404) {
          setMissing(true);
          return;
        }
        // Network hiccup or rate limit: keep trying.
      }
      if (Date.now() - started > SLOW_AFTER_MS) {
        setSlow(true);
        return;
      }
      timer = window.setTimeout(tick, POLL_MS);
    };
    void tick();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [paymentId, locale]);

  const state = status?.status;
  return (
    <div className="screen screen-form">
      <div className="content center-state" aria-live="polite" style={{ textAlign: "center", alignItems: "center" }}>
        {missing ? (
          <>
            <ErrorNote>{p("missingPayment")}</ErrorNote>
            <Button variant="tonal" label={p("buyMore")} to="/pass" />
          </>
        ) : state === "successful" ? (
          <>
            <span className="success-icon"><Icon name="check" size={32} color="var(--on-primary)" /></span>
            <h1 className="t-title">{p("returnSuccess")}</h1>
            <p className="t-body">{p("returnSuccessLead", { n: status!.credits, balance: status!.passCredits })}</p>
            <div className="row-wrap" style={{ justifyContent: "center" }}>
              <Button icon="search" label={p("findTeacher")} to="/discover" />
              <Button variant="outlined" label={p("buyMore")} to="/pass" />
            </div>
          </>
        ) : state === "failed" || state === "expired" ? (
          <>
            <span className="success-icon" style={{ background: "var(--error)" }}><Icon name="priority-high" size={32} color="var(--on-primary)" /></span>
            <h1 className="t-title">{p("returnFailed")}</h1>
            <p className="t-body">{p("returnFailedLead")}</p>
            <Button label={p("tryAgain")} to="/pass" />
          </>
        ) : (
          <>
            <span className="spinner" aria-hidden="true" />
            <h1 className="t-title">{p("returnPending")}</h1>
            <p className="t-body muted">{slow ? p("returnSlow") : p("returnPendingLead")}</p>
          </>
        )}
      </div>
    </div>
  );
}
