import { useEffect, useState } from "react";
import { api, ApiError, type PaymentStatus } from "../api";
import { useAccount } from "../account";
import { useI18n } from "../i18n";
import { Link } from "../router";

const FINAL = new Set(["successful", "failed", "expired"]);
const POLL_MS = 3000;
// After this long still pending, say so; the webhook will still credit later.
const SLOW_AFTER_MS = 3 * 60 * 1000;

/** Where Fapshi sends the payer back. Polls until the payment settles. */
export function Return({ paymentId }: { paymentId: string | null }) {
  const { t } = useI18n();
  const { refresh } = useAccount();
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
        const s = await api.paymentStatus(paymentId);
        if (stopped) return;
        setStatus(s);
        if (FINAL.has(s.status)) {
          refresh();
          return;
        }
      } catch (e) {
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
    tick();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [paymentId, refresh]);

  if (missing) {
    return (
      <section className="wrap section narrow">
        <p className="error">{t("missingPayment")}</p>
        <Link to="/" className="btn">{t("buyMore")}</Link>
      </section>
    );
  }

  const state = status?.status;
  return (
    <section className="wrap section narrow" aria-live="polite">
      {state === "successful" ? (
        <>
          <div className="badge badge-ok" aria-hidden="true">✓</div>
          <h1>{t("returnSuccess")}</h1>
          <p>{t("returnSuccessLead", { n: status!.credits, balance: status!.passCredits })}</p>
          <p className="muted">{t("returnNext")}</p>
          <Link to="/" className="btn">{t("buyMore")}</Link>
        </>
      ) : state === "failed" || state === "expired" ? (
        <>
          <div className="badge badge-bad" aria-hidden="true">!</div>
          <h1>{t("returnFailed")}</h1>
          <p>{t("returnFailedLead")}</p>
          <Link to="/" className="btn btn-primary">{t("tryAgain")}</Link>
        </>
      ) : (
        <>
          <div className="spinner" aria-hidden="true" />
          <h1>{t("returnPending")}</h1>
          <p>{slow ? t("returnSlow") : t("returnPendingLead")}</p>
        </>
      )}
    </section>
  );
}
