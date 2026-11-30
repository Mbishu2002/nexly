import { useEffect, useState } from "react";
import { api, ApiError, type Package } from "../api";
import { useAccount } from "../account";
import { errorKey } from "../errors";
import { formatXaf, useI18n, type Strings } from "../i18n";
import { Link } from "../router";
import { packageName } from "./Packages";

/** Fapshi wants 9 digits starting with 6; people type +237, spaces, dots. */
export function normalizePhone(raw: string): string | null {
  let digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("237")) digits = digits.slice(3);
  return /^6\d{8}$/.test(digits) ? digits : null;
}

export function Checkout({ packageId }: { packageId: string }) {
  const { t, locale } = useI18n();
  const { me } = useAccount();
  const [pkg, setPkg] = useState<Package | null | undefined>(undefined);
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<keyof Strings | null>(null);

  useEffect(() => {
    api
      .packages()
      .then((all) => setPkg(all.find((p) => p.id === packageId) ?? null))
      .catch(() => setError("packagesError"));
  }, [packageId]);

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
      const { paymentUrl } = await api.checkout({ packageId, phone: number });
      // Fapshi's hosted page; it sends the payer back to /checkout/return.
      window.location.assign(paymentUrl);
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError && err.status === 502) setError("providerError");
      else if (err instanceof ApiError && err.status === 404) setError("unknownPackage");
      else setError(errorKey(err));
    }
  };

  if (pkg === null) {
    return (
      <section className="wrap section narrow">
        <p className="error">{t("unknownPackage")}</p>
        <Link to="/" className="btn">{t("back")}</Link>
      </section>
    );
  }

  return (
    <section className="wrap section narrow">
      <Link to="/" className="link">← {t("back")}</Link>
      <h1>{t("checkoutTitle")}</h1>
      {pkg ? (
        <div className="summary">
          <div>
            <strong>{packageName(pkg, t)}</strong>
            <span className="muted">
              {" "}· {pkg.credits} {pkg.credits === 1 ? t("lesson") : t("lessons")}
            </span>
          </div>
          <strong className="price">{formatXaf(pkg.amountXaf, locale)}</strong>
        </div>
      ) : null}
      {me ? <p className="muted">{t("hello")} {me.name} · {t("balanceLine", { n: me.passCredits })}</p> : null}

      <form className="form" onSubmit={pay}>
        <label>
          {t("phone")}
          <input inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)}
                 placeholder="6 70 00 00 00" required />
          <span className="hint">{t("phoneHint")}</span>
        </label>
        {error ? <p className="error" role="alert">{t(error)}</p> : null}
        <button className="btn btn-primary" disabled={busy || !pkg}>
          {pkg ? t("pay", { price: formatXaf(pkg.amountXaf, locale) }) : "…"}
        </button>
        <p className="hint">{t("payNote")}</p>
      </form>
    </section>
  );
}
