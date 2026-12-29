import { useEffect, useState } from "react";
import { Button, Empty, Icon, Success } from "../components/ui";
import { ApiError } from "../lib/api";
import { useI18n } from "../lib/i18n";
import type { ScreenProps } from "../lib/screen";
import { useWebT } from "../lib/webStrings";
import { nextFor, passApi, type PaymentStatus } from "./api";
import { usePassT } from "./strings";

const FINAL = new Set(["successful", "failed", "expired"]);
const POLL_MS = 3000;
// After this long still pending, say so; the webhook will still credit later.
const SLOW_AFTER_MS = 3 * 60 * 1000;

/** Where Fapshi sends the payer back. Polls until the payment settles. */
export default function Return({ query }: ScreenProps) {
  const { locale } = useI18n();
  const p = usePassT();
  const w = useWebT();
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

  if (missing) {
    return (
      <div className="screen">
        <Empty icon="receipt-long">{p("missingPayment")}</Empty>
        <div className="center">
          <Button variant="link" label={w("purchases")} to="/pass/history" />
        </div>
      </div>
    );
  }
  const state = status?.status;
  // Back to the lesson they were booking when the credits ran out.
  const next = paymentId ? nextFor(paymentId) : null;
  return (
    <div className="screen" aria-live="polite">
      {state === "successful" ? (
        <Success
          icon={<Icon name="check" size={40} />}
          title={p("returnSuccess")}
          body={p(status!.credits === 1 ? "returnSuccessOne" : "returnSuccessLead", { n: status!.credits, balance: status!.passCredits })}
        >
          <Button full label={p(next ? "continueBooking" : "findTeacher")} to={next ?? "/discover"} />
          <Button variant="link" className="quiet" label={w("purchases")} to="/pass/history" />
        </Success>
      ) : state === "failed" || state === "expired" ? (
        <Success icon={<Icon name="priority-high" size={40} />} tone="error" title={p("returnFailed")} body={p("returnFailedLead")}>
          <Button full label={p("tryAgain")} to={`/pass${next ? `?next=${encodeURIComponent(next)}` : ""}`} />
          <Button variant="link" className="quiet" label={w("help")} to="/settings/help" />
        </Success>
      ) : (
        <Success icon={<span className="spinner spinner-lg" />} tone="none" title={p("returnPending")} body={p(slow ? "returnSlow" : "returnPendingLead")}>
          {slow ? <Button variant="link" label={w("purchases")} to="/pass/history" /> : null}
        </Success>
      )}
    </div>
  );
}
