/* A small router: path patterns with :params, history navigation, and a
 * back() that leaves the app's history or falls back to a parent route.
 * Hosting must serve index.html for every path (an SPA fallback). */

import { useEffect, useState } from "react";

type Loc = { path: string; query: URLSearchParams };

function read(): Loc {
  return { path: location.pathname.replace(/\/+$/, "") || "/", query: new URLSearchParams(location.search) };
}

/** Index of this entry in our own history, so back() knows if it can go back. */
function depth(): number {
  return (history.state as { depth?: number } | null)?.depth ?? 0;
}

export function navigate(to: string, { replace = false } = {}): void {
  if (replace) history.replaceState({ depth: depth() }, "", to);
  else history.pushState({ depth: depth() + 1 }, "", to);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo(0, 0);
}

export function canGoBack(): boolean {
  return depth() > 0;
}

/** Back within the app, or to `fallback` when the page was opened directly. */
export function back(fallback = "/discover"): void {
  if (canGoBack()) history.back();
  else navigate(fallback, { replace: true });
}

export function useLocation(): Loc {
  const [loc, setLoc] = useState(read);
  useEffect(() => {
    const on = () => setLoc(read());
    window.addEventListener("popstate", on);
    return () => window.removeEventListener("popstate", on);
  }, []);
  return loc;
}

/** `match("/teacher/:id", "/teacher/t-1")` -> `{ id: "t-1" }`, or null. */
export function match(pattern: string, path: string): Record<string, string> | null {
  const p = pattern.split("/");
  const a = path.split("/");
  if (p.length !== a.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(":")) {
      // A hand-typed address can hold a stray %: no match, not a crash.
      try {
        params[p[i].slice(1)] = decodeURIComponent(a[i]);
      } catch {
        return null;
      }
    }
    else if (p[i] !== a[i]) return null;
  }
  return params;
}

type LinkProps = Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { to: string; replace?: boolean };

/** An <a> that navigates without a page load; modified clicks open a tab. */
export function Link({ to, replace, onClick, ...rest }: LinkProps) {
  return (
    <a
      href={to}
      {...rest}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        navigate(to, { replace });
      }}
    />
  );
}
