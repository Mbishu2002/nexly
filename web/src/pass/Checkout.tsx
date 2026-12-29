import { useState } from "react";
import { AppBar, Button, Empty, ErrorNote, Loader } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { useQuery, useWide } from "../lib/hooks";
import { formatXaf, useI18n } from "../lib/i18n";
import type { ScreenProps } from "../lib/screen";
import { normalizePhone, passApi, rememberNext, safeNext, type Package } from "./api";
import { packageName } from "./Packages";
import { usePassT, type PassStrings } from "./strings";

export default function Checkout({ params, query }: ScreenProps) {
  const p = usePassT();
  const next = safeNext(query.get("next"));
  const packages = useQuery((o) => passApi.packages(o.locale));
  const back = `/pass${next ? `?next=${encodeURIComponent(next)}` : ""}`;
  return (
    <div className="screen">
      <AppBar title="" fallback={back} />
      <Loader query={packages} skeleton="form" page>
        {(list) => {
          const pkg = list.find((x) => x.id === params.packageId);
          if (pkg) return <Pay pkg={pkg} next={next} />;
          return (
            <>
              <Empty icon="search-off">{p("unknownPackage")}</Empty>
              <div className="center">
                <Button variant="link" label={p("seePackages")} to={back} />
              </div>
            </>
          );
        }}
      </Loader>
    </div>
  );
}

function Pay({ pkg, next }: { pkg: Package; next: string | null }) {
  const { locale } = useI18n();
  const p = usePassT();
  const wide = useWide();
  const me = useQuery((o) => api.getStudent(o));
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<keyof PassStrings | null>(null);
  const price = formatXaf(pkg.amountXaf, locale);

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
      const { paymentId, paymentUrl } = await passApi.checkout({ packageId: pkg.id, phone: number }, locale);
      rememberNext(paymentId, next);
      // Fapshi's hosted page; it sends the payer back to /checkout/return.
      window.location.assign(paymentUrl);
    } catch (err) {
      setBusy(false);
      const status = err instanceof ApiError ? err.status : -1;
      setError(
        status === 502 ? "providerError" : status === 409 ? "trialUsed" : status === 404 ? "unknownPackage" : status === 429 ? "tooMany" : status === 0 ? "network" : "generic",
      );
    }
  };

  const facts = [
    { label: packageName(pkg, p), value: price },
    ...(me.data ? [{ label: p("balanceAfter"), value: String(me.data.passCredits + pkg.credits) }] : []),
  ];

  return (
    <div className="content content-tight">
      <h1 className="t-title">{p("checkoutTitle")}</h1>
      <div className="split">
        <div>
          <form className="stack-form measure" onSubmit={pay} noValidate>
            <div className="field">
              <label htmlFor="momo" className="label">
                {p("phone")}
              </label>
              <input
                id="momo"
                className="input num"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="6 70 00 00 00"
                aria-describedby="momo-hint"
                aria-invalid={error === "phoneInvalid"}
              />
              <span id="momo-hint" className={error === "phoneInvalid" ? "error-text" : "hint"} role={error === "phoneInvalid" ? "alert" : undefined}>
                {p(error === "phoneInvalid" ? "phoneInvalid" : "phoneHint")}
              </span>
            </div>
            {error && error !== "phoneInvalid" ? <ErrorNote>{p(error)}</ErrorNote> : null}
            <Button className={wide ? "self-start" : undefined} full={!wide} type="submit" busy={busy} label={p("pay", { price })} />
            <p className="hint">{p("payNote")}</p>
          </form>
        </div>
        <aside className="aside-sticky order-first">
          <section>
            <h2 className="t-heading mb-md">{p("orderTitle")}</h2>
            <dl className="facts">
              {facts.map((f) => (
                <div key={f.label}>
                  <dt className="t-body muted">{f.label}</dt>
                  <dd className="t-body semibold num">{f.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
}
