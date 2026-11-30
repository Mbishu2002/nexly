/* No router library: the path, a navigate() that pushes history and re-renders.
 * Hosting must serve index.html for every path (an SPA fallback). */

import { useEffect, useState } from "react";

export function navigate(to: string, { replace = false } = {}): void {
  if (replace) history.replaceState(null, "", to);
  else history.pushState(null, "", to);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export function useLocation(): { path: string; query: URLSearchParams } {
  const read = () => ({ path: location.pathname, query: new URLSearchParams(location.search) });
  const [loc, setLoc] = useState(read);
  useEffect(() => {
    const on = () => setLoc(read());
    window.addEventListener("popstate", on);
    return () => window.removeEventListener("popstate", on);
  }, []);
  return loc;
}

/** "/users/:id" against "/users/u-1" -> { id: "u-1" }; null when it does not match. */
export function matchPath(pattern: string, path: string): Record<string, string> | null {
  const p = pattern.split("/").filter(Boolean);
  const s = path.split("/").filter(Boolean);
  if (p.length !== s.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(":")) params[p[i].slice(1)] = decodeURIComponent(s[i]);
    else if (p[i] !== s[i]) return null;
  }
  return params;
}

/** A filter kept in the query string, so Back from a detail page returns to the same tab. */
export function useQueryState<T extends string>(key: string, fallback: T): [T, (v: T) => void] {
  const { path, query } = useLocation();
  const value = (query.get(key) as T | null) ?? fallback;
  const set = (v: T) => {
    const next = new URLSearchParams(location.search);
    if (v === fallback) next.delete(key);
    else next.set(key, v);
    const qs = next.toString();
    navigate(qs ? `${path}?${qs}` : path, { replace: true });
  };
  return [value, set];
}

/** An <a> that navigates without a page load. */
export function Link({
  to, children, ...rest
}: { to: string; children: React.ReactNode } & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "onClick">) {
  return (
    <a
      {...rest}
      href={to}
      onClick={(e) => {
        // A link inside a clickable table row must not also trigger the row.
        e.stopPropagation();
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        navigate(to);
      }}
    >
      {children}
    </a>
  );
}
