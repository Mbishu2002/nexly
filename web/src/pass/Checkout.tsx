import { useState } from "react";
import { AppBar, Button, ErrorNote } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { useQuery } from "../lib/hooks";
import { formatXaf, useI18n } from "../lib/i18n";
import type { ScreenProps } from "../lib/screen";
import { normalizePhone, passApi } from "./api";
import { packageName } from "./Packages";
import { usePassT, type PassStrings } from "./strings";

export default function Checkout({ params }: ScreenProps) {
  const { locale } = useI18n();
  const p = usePassT();
  const packageId = params.packageId;
  const packages = useQuery((o) => passApi.packages(o.locale), [locale]);
  const me = useQuery((o) => api.getStudent(o));
  const pkg = packages.data?.find((x) => x.id === packageId) ?? null;
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<keyof PassStrings | null>(null);

  const pay = async (e: React.FormEvent) => {
    e.preventDefault();
    const number = normalizePhone(phone);
    if (!number) {
      setError("phoneInvalid");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const { paymentUrl } = await passApi.checkout({ packageId, phone: number }, locale);
      // Fapshi's hosted page; it sends the payer back to /checkout/return.
      window.location.assign(paymentUrl);
    } catch (err) {
      setBusy(false);
      const status = err instanceof ApiError ? err.status : -1;
      setError(
        status === 502 ? "providerError" : status === 404 ? "unknownPackage" : status === 429 ? "tooMany" : status === 0 ? "network" : "generic",
      );
    }
  };

  return (
    <div className="screen screen-form">
      <AppBar title={p("checkoutTitle")} fallback="/pass" />
      <div className="content">
        {packages.error ? <ErrorNote>{p("packagesError")}</ErrorNote> : null}
        {packages.data && !pkg ? (
          <>
            <ErrorNote>{p("unknownPackage")}</ErrorNote>
            <Button variant="tonal" label={p("buyMore")} to="/pass" />
          </>
        ) : (
          <>
            <div className="row gap-md">
              <div className="grow">
                <p className="t-subheading">{pkg ? packageName(pkg, p) : "…"}</p>
                {pkg ? (
                  <p className="t-caption muted">
                    {pkg.credits} {pkg.credits === 1 ? p("lesson") : p("lessons")}
                  </p>
                ) : null}
              </div>
              {pkg ? <span className="t-heading num c-primary">{formatXaf(pkg.amountXaf, locale)}</span> : null}
            </div>
            <hr className="divider" />
            {me.data ? <p className="t-label muted">{me.data.name} · {p("balanceLine", { n: me.data.passCredits })}</p> : null}

            <form className="stack" onSubmit={pay} noValidate>
              <div className="field">
                <label htmlFor="momo" className="t-label">{p("phone")}</label>
                <input
                  id="momo"
                  className="input"
                  inputMode="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="6 70 00 00 00"
                  aria-describedby="momo-hint"
                  aria-invalid={error === "phoneInvalid"}
                  required
                />
                <span id="momo-hint" className="t-caption muted">{p("phoneHint")}</span>
              </div>
              {error ? <ErrorNote>{p(error)}</ErrorNote> : null}
              <Button
                full
                type="submit"
                icon="lock"
                busy={busy}
                disabled={!pkg}
                label={pkg ? p("pay", { price: formatXaf(pkg.amountXaf, locale) }) : "…"}
              />
              <p className="t-caption muted">{p("payNote")}</p>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
