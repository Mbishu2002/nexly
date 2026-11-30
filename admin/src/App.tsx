import { useEffect, type ComponentType } from "react";
import { Link, matchPath, useLocation } from "./router";
import { MODE, useStore } from "./store";
import { Avatar, NotFound } from "./ui";
import { sla } from "./format";
import { Overview } from "./pages/Overview";
import { Queue } from "./pages/Queue";
import { Users } from "./pages/Users";
import { Teachers } from "./pages/Teachers";
import { Money } from "./pages/Money";
import { Audit } from "./pages/Audit";
import { QueueItemPage } from "./pages/QueueItem";
import { UserDetail } from "./pages/UserDetail";
import { ApplicationDetail } from "./pages/ApplicationDetail";
import { PayoutDetail, PaymentDetail } from "./pages/MoneyDetail";
import { SignIn } from "./pages/SignIn";

type Params = Record<string, string>;

/** The sidebar sections. */
const PAGES = [
  { path: "/", label: "Overview" },
  { path: "/queue", label: "Moderation queue" },
  { path: "/users", label: "Users" },
  { path: "/teachers", label: "Teacher applications" },
  { path: "/money", label: "Payouts & payments" },
  { path: "/audit", label: "Audit trail" },
] as const;

/** Every page, list and detail, with the section it belongs to. */
const ROUTES: { pattern: string; section: string; title: string; el: ComponentType<{ params: Params }> }[] = [
  { pattern: "/", section: "/", title: "Overview", el: Overview },
  { pattern: "/queue", section: "/queue", title: "Moderation queue", el: Queue },
  { pattern: "/queue/:id", section: "/queue", title: "Queue item", el: QueueItemPage },
  { pattern: "/users", section: "/users", title: "Users", el: Users },
  { pattern: "/users/:id", section: "/users", title: "User", el: UserDetail },
  { pattern: "/teachers", section: "/teachers", title: "Teacher applications", el: Teachers },
  { pattern: "/teachers/:id", section: "/teachers", title: "Application", el: ApplicationDetail },
  { pattern: "/money", section: "/money", title: "Payouts & payments", el: Money },
  { pattern: "/money/payouts/:id", section: "/money", title: "Payout", el: PayoutDetail },
  { pattern: "/money/payments/:id", section: "/money", title: "Payment", el: PaymentDetail },
  { pattern: "/audit", section: "/audit", title: "Audit trail", el: Audit },
];

function resolve(path: string) {
  const clean = path.length > 1 ? path.replace(/\/+$/, "") : path;
  for (const r of ROUTES) {
    const params = matchPath(r.pattern, clean);
    if (params) return { route: r, params };
  }
  return null;
}

export function App() {
  const { phase, notice, setNotice } = useStore();
  return (
    <>
      {phase === "signedOut" ? <SignIn /> : phase === "loading" ? <Loading /> : <Shell />}
      {notice && (
        <div className={`toast toast-${notice.tone}`} role={notice.tone === "bad" ? "alert" : "status"}>
          <span>{notice.text}</span>
          <button type="button" className="toast-close" aria-label="Close" onClick={() => setNotice(null)}>×</button>
        </div>
      )}
    </>
  );
}

function Loading() {
  return (
    <main className="signin">
      <div className="ndop" aria-hidden="true" />
      <p className="loading">Loading the dashboard…</p>
    </main>
  );
}

function Shell() {
  const { path } = useLocation();
  const { state, actions } = useStore();
  const hit = resolve(path);
  const section = hit?.route.section ?? "";
  const title = hit?.route.title ?? "Not found";
  const Page = hit?.route.el;

  useEffect(() => {
    document.title = `${title} · Nexly Admin`;
  }, [title]);

  const open = state.queue.filter((q) => q.status === "open");
  const overdue = open.filter((q) => sla(q).tone === "bad").length;
  const badges: Record<string, { n: number; urgent: boolean } | undefined> = {
    "/queue": { n: open.length, urgent: overdue > 0 },
    "/teachers": { n: state.applications.filter((a) => a.status === "pending").length, urgent: false },
    "/money": { n: state.payouts.filter((p) => p.status === "failed").length, urgent: true },
  };

  return (
    <div className="shell">
      <a className="skip" href="#main">Skip to content</a>
      <aside className="side">
        <div className="ndop" aria-hidden="true" />
        <div className="side-inner">
          <Link to="/" className="brand">
            <img src="/mark.png" alt="" width="34" height="34" />
            <span className="wordmark"><span className="n">N</span>exly</span>
            <span className="brand-tag">Admin</span>
          </Link>
          <nav aria-label="Admin">
            <ul className="nav">
              {PAGES.map((p) => {
                const b = badges[p.path];
                return (
                  <li key={p.path}>
                    <Link
                      to={p.path}
                      className={`nav-link${p.path === section ? " on" : ""}`}
                      aria-current={p.path === section ? "page" : undefined}
                    >
                      <span>{p.label}</span>
                      {b && b.n > 0 && (
                        <span className={`nav-count${b.urgent ? " urgent" : ""}`}>
                          {b.n}
                          <span className="sr"> {b.urgent ? "need attention" : "waiting"}</span>
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="side-foot">
            <div className="me">
              <Avatar name={state.me.name || "?"} />
              <span>
                <b>{state.me.name}</b>
                <small>{state.me.email}</small>
              </span>
            </div>
            {MODE === "demo" ? (
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => {
                  if (confirm("Put all the demo data back the way it started?")) actions.reset();
                }}
              >
                Reset demo data
              </button>
            ) : (
              <button type="button" className="btn btn-ghost btn-small" onClick={actions.signOut}>Sign out</button>
            )}
          </div>
        </div>
      </aside>
      <main id="main" className="main">
        {MODE === "demo" && (
          <div className="demo-note" role="note">
            Demo data. Set VITE_API_URL to use the real API.
          </div>
        )}
        {Page ? <Page key={path} params={hit!.params} /> : <NotFound what="page" back="/" backLabel="Overview" />}
      </main>
    </div>
  );
}
