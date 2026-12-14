import { useMemo } from "react";
import { Button, Card, Chip, ErrorNote, LocaleToggle } from "../components/ui";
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
  const query = useQuery((o) => passApi.packages(o.locale), [locale]);
  const me = useQuery((o) => (signedIn ? api.getStudent(o) : Promise.resolve(null)), [signedIn]);

  const packages = useMemo(() => [...(query.data ?? [])].sort((a, b) => a.credits - b.credits), [query.data]);
  // The cheapest per lesson among multi-lesson packs.
  const best = packages
    .filter((x) => x.credits > 1)
    .reduce<Package | null>((b, x) => (!b || x.amountXaf / x.credits < b.amountXaf / b.credits ? x : b), null);

  return (
    <div className="screen">
      {!signedIn ? (
        <header className="tabheader">
          <Link to="/" className="brand" style={{ color: "var(--on-surface)", gap: 8 }}>
            <img src="/mark.png" alt="" style={{ height: 24 }} />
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
          <ul className="packages">
            {packages.map((x) => (
              <li key={x.id}>
                <Card className={`package${best?.id === x.id ? " best" : ""}`}>
                  {best?.id === x.id ? (
                    <span className="tag">
                      <Chip label={p("bestValue")} tone="secondary" icon="star" />
                    </span>
                  ) : null}
                  <h3 className="t-subheading">{packageName(x, p)}</h3>
                  <p className="price">{formatXaf(x.amountXaf, locale)}</p>
                  <p className="t-caption muted">
                    {x.credits} {x.credits === 1 ? p("lesson") : p("lessons")}
                    {x.credits > 1 ? ` · ${p("perLesson", { price: formatXaf(Math.round(x.amountXaf / x.credits), locale) })}` : ""}
                  </p>
                  <Button
                    full
                    variant={best?.id === x.id ? "filled" : "tonal"}
                    label={p("choose")}
                    to={signedIn ? `/pass/${x.id}` : `/sign-in?next=${encodeURIComponent(`/pass/${x.id}`)}`}
                  />
                </Card>
              </li>
            ))}
          </ul>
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
