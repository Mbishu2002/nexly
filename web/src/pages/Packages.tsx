import { useEffect, useState } from "react";
import { api, type Package } from "../api";
import { formatXaf, useI18n } from "../i18n";
import { Link } from "../router";

export function packageName(p: Package, t: ReturnType<typeof useI18n>["t"]): string {
  return p.credits === 1 ? t("trialName") : t("packName", { n: p.credits });
}

/** The home page: what a Pass is, the packages and their prices. */
export function Packages() {
  const { t, locale } = useI18n();
  const [packages, setPackages] = useState<Package[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    api
      .packages()
      .then((p) => setPackages([...p].sort((a, b) => a.credits - b.credits)))
      .catch(() => setFailed(true));
  }, []);

  // The cheapest per lesson among multi-lesson packs.
  const best = packages
    ?.filter((p) => p.credits > 1)
    .reduce<Package | null>(
      (b, p) => (!b || p.amountXaf / p.credits < b.amountXaf / b.credits ? p : b),
      null,
    );

  return (
    <>
      <section className="hero">
        <div className="wrap">
          <h1>{t("heroTitle")}</h1>
          <p className="lead">{t("heroLead")}</p>
        </div>
      </section>

      <section className="wrap section">
        <h2>{t("packagesTitle")}</h2>
        {failed ? <p className="error">{t("packagesError")}</p> : null}
        {!packages && !failed ? <p className="muted">…</p> : null}
        <ul className="packages">
          {packages?.map((p) => (
            <li key={p.id} className={`package${best?.id === p.id ? " package-best" : ""}`}>
              {best?.id === p.id ? <span className="tag">{t("bestValue")}</span> : null}
              <h3>{packageName(p, t)}</h3>
              <p className="price">{formatXaf(p.amountXaf, locale)}</p>
              <p className="muted">
                {p.credits} {p.credits === 1 ? t("lesson") : t("lessons")}
                {p.credits > 1
                  ? ` · ${t("perLesson", { price: formatXaf(Math.round(p.amountXaf / p.credits), locale) })}`
                  : ""}
              </p>
              <Link to={`/checkout/${p.id}`} className="btn btn-primary">
                {t("choose")}
              </Link>
            </li>
          ))}
        </ul>

        <h2 className="how-title">{t("howTitle")}</h2>
        <ol className="how">
          <li>{t("how1")}</li>
          <li>{t("how2")}</li>
          <li>{t("how3")}</li>
        </ol>
      </section>
    </>
  );
}
