import { useMemo, useState } from "react";
import { Button, Chip, ErrorNote, LocaleToggle } from "../components/ui";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useQuery } from "../lib/hooks";
import { formatXaf, useI18n } from "../lib/i18n";
import { Link } from "../lib/router";
import type { ScreenProps } from "../lib/screen";
import { useWebT } from "../lib/webStrings";
import { passApi, type Package } from "./api";
import { usePassT } from "./strings";

export function packageName(pkg: Package, p: ReturnType<typeof usePassT>): string {
  return pkg.credits === 1 ? p("trialName") : p("packName", { n: pkg.credits });
}

/** What a Pass is, the packages and their prices. Public: shown signed out too. */
export default function Packages(_: ScreenProps) {
  const { locale } = useI18n();
  const p = usePassT();
  const w = useWebT();
  const { status } = useAuth();
  const signedIn = status === "signedIn";
  const query = useQuery((o) => passApi.packages(o.locale), [locale, signedIn]);
  const me = useQuery((o) => (signedIn ? api.getStudent(o) : Promise.resolve(null)), [signedIn]);

  const packages = useMemo(() => [...(query.data ?? [])].sort((a, b) => a.credits - b.credits), [query.data]);
  // The cheapest per lesson among multi-lesson packs.
  const best = packages
    .filter((x) => x.credits > 1)
    .reduce<Package | null>((b, x) => (!b || x.amountXaf / x.credits < b.amountXaf / b.credits ? x : b), null);
  // One pick, then one button. Best value is the default.
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = packages.find((x) => x.id === pickedId) ?? best ?? packages[0] ?? null;
  const next = picked ? `/pass/${picked.id}` : "/pass";

  return (
    <div className="screen">
      {!signedIn ? (
        <header className="tabheader">
          <Link to="/" className="brand c-on-surface gap-sm">
            <img src="/mark.png" alt="" className="brand-mark" />
            <span className="t-subheading">Nexly</span>
          </Link>
          <span className="grow" />
          <LocaleToggle />
          <Button variant="tonal" label={p("signInToBuy")} to="/sign-in?next=/pass" />
        </header>
      ) : null}
      <div className="content content-loose">
        <section className="hero stack">
          <h1 className="t-display hero-title">{p("heroTitle")}</h1>
          <p className="t-body hero-lead">{p("heroLead")}</p>
          {me.data ? <p className="t-label hero-meta">{p("balanceLine", { n: me.data.passCredits })}</p> : null}
        </section>

        <section className="stack">
          <h2 className="t-heading">{p("packagesTitle")}</h2>
          {query.error ? <ErrorNote>{p("packagesError")}</ErrorNote> : null}
          {query.loading && !query.data ? <span className="spinner" aria-label="…" /> : null}
          {packages.length ? (
            <>
              <div className="options" role="radiogroup" aria-label={p("packagesTitle")}>
                {packages.map((x) => {
                  const on = picked?.id === x.id;
                  return (
                    <button key={x.id} type="button" role="radio" aria-checked={on} className={`choice${on ? " on" : ""}`} onClick={() => setPickedId(x.id)}>
                      <span className="radio" aria-hidden="true" />
                      <span className="grow stack-sm">
                        <span className="row-wrap gap-xs">
                          <span className="t-subheading nowrap">{packageName(x, p)}</span>
                          {best?.id === x.id ? <Chip label={p("bestValue")} tone="secondary" icon="star" /> : null}
                        </span>
                        <span className="t-caption muted">
                          {x.credits} {x.credits === 1 ? p("lesson") : p("lessons")}
                          {x.credits > 1 ? ` · ${p("perLesson", { price: formatXaf(Math.round(x.amountXaf / x.credits), locale) })}` : ""}
                        </span>
                      </span>
                      <span className="t-heading num c-primary nowrap">{formatXaf(x.amountXaf, locale)}</span>
                    </button>
                  );
                })}
              </div>
              <div>
                <Button label={p("choose")} icon="arrow-forward" to={signedIn ? next : `/sign-in?next=${encodeURIComponent(next)}`} />
              </div>
            </>
          ) : null}
        </section>

        <section className="stack">
          <h2 className="t-heading">{p("howTitle")}</h2>
          <ol className="how t-body">
            <li>{p("how1")}</li>
            <li>{p("how2")}</li>
            <li>{p("how3")}</li>
          </ol>
        </section>
        {!signedIn ? (
          <p className="t-label muted">
            <Link to="/settings/help">{w("help")}</Link>
          </p>
        ) : null}
      </div>
    </div>
  );
}
