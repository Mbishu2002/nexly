import { useMemo, useState } from "react";
import { errorText } from "@shared/errors";
import { AppBar, Button, Loader, RadioGroup, Section, Status } from "../components/ui";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useQuery, useWide } from "../lib/hooks";
import { formatXaf, useI18n } from "../lib/i18n";
import type { ScreenProps } from "../lib/screen";
import { useWebT } from "../lib/webStrings";
import { passApi, safeNext, type Package } from "./api";
import { usePassT } from "./strings";

export function packageName(pkg: Package, p: ReturnType<typeof usePassT>): string {
  return pkg.credits === 1 ? p("trialName") : p("packName", { n: pkg.credits });
}

/** The packages and their prices. Public: shown signed out too. `?next=` is
 *  where the learner was going when the credits ran out. */
export default function Packages({ query: params }: ScreenProps) {
  const { locale } = useI18n();
  const p = usePassT();
  const w = useWebT();
  const wide = useWide();
  const { status } = useAuth();
  const signedIn = status === "signedIn";
  const query = useQuery((o) => passApi.packages(o.locale), [signedIn]);
  const me = useQuery((o) => (signedIn ? api.getStudent(o) : Promise.resolve(null)), [signedIn]);

  const packages = useMemo(() => [...(query.data ?? [])].sort((a, b) => a.credits - b.credits), [query.data]);
  // The cheapest per lesson among multi-lesson packs, picked to begin with.
  const best = packages
    .filter((x) => x.credits > 1)
    .reduce<Package | null>((b, x) => (!b || x.amountXaf / x.credits < b.amountXaf / b.credits ? x : b), null);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = packages.find((x) => x.id === pickedId) ?? best ?? packages[0] ?? null;

  const next = safeNext(params.get("next"));
  const checkout = `/pass/${picked?.id}${next ? `?next=${encodeURIComponent(next)}` : ""}`;
  const action = picked ? (
    <Button className="self-start" full={!wide} label={p(signedIn ? "choose" : "signInToBuy")} to={signedIn ? checkout : `/sign-in?next=${encodeURIComponent(checkout)}`} />
  ) : null;

  return (
    <div className="screen">
      {signedIn ? <AppBar title="" fallback="/profile" /> : null}
      <div className="content">
        <div className="split">
          <div className="sections">
            <header className="stack-sm">
              <h1 className="t-title">{p("title")}</h1>
              <p className="t-body muted measure">{p("lead")}</p>
            </header>
            <div className="stack-lg">
              <Loader query={query}>
                {() => (
                  <RadioGroup className="options" label={p("title")}>
                    {packages.map((x) => {
                      const on = picked?.id === x.id;
                      return (
                        <button key={x.id} type="button" role="radio" aria-checked={on} className={`choice${on ? " on" : ""}`} onClick={() => setPickedId(x.id)}>
                          <span className="radio" aria-hidden="true" />
                          <span className="grow stack-sm">
                            <span className="t-subheading">{packageName(x, p)}</span>
                            <span className="t-label muted">
                              {x.credits > 1 ? p("perLesson", { price: formatXaf(Math.round(x.amountXaf / x.credits), locale) }) : p("trialHint")}
                            </span>
                            {best?.id === x.id ? <Status label={p("bestValue")} /> : null}
                          </span>
                          <span className="t-heading num nowrap">{formatXaf(x.amountXaf, locale)}</span>
                        </button>
                      );
                    })}
                  </RadioGroup>
                )}
              </Loader>
              {action}
            </div>
          </div>

          <aside className="aside-sticky">
            {me.data ? (
              <section>
                <h2 className="t-label muted">{p("balance")}</h2>
                <p className="t-display num">{me.data.passCredits}</p>
                <Button variant="link" label={w("purchases")} to="/pass/history" />
              </section>
            ) : null}
            {me.error ? <p className="t-label muted">{errorText(me.error, locale)}</p> : null}
            <Section title={p("howTitle")}>
              <ol className="how t-body">
                <li>{p("how1")}</li>
                <li>{p("how2")}</li>
                <li>{p("how3")}</li>
              </ol>
            </Section>
            <Button variant="link" className="quiet self-start" label={w("help")} to="/settings/help" />
          </aside>
        </div>
      </div>
    </div>
  );
}
