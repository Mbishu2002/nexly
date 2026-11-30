import { useEffect, useState, type ReactNode } from "react";
import { dateTime, initials } from "./format";
import { Link, navigate } from "./router";
import { useUser } from "./store";

export type Tone = "ok" | "warn" | "bad" | "info" | "quiet";

const GLYPH: Record<Tone, ReactNode> = {
  ok: <path d="M3.5 8.5l3 3 6-7" />,
  warn: <path d="M8 3.5v5.5M8 12v.5" />,
  bad: <path d="M8 3.5v5.5M8 12v.5" />,
  info: <path d="M8 7v5M8 4v.5" />,
  quiet: <path d="M4 8h8" />,
};

/** State is never colour alone: every pill carries an icon and a word. */
export function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={`pill pill-${tone}`}>
      <svg viewBox="0 0 16 16" aria-hidden="true" className="pill-icon">
        {tone === "bad" && <circle cx="8" cy="8" r="7" className="pill-ring" />}
        {GLYPH[tone]}
      </svg>
      {children}
    </span>
  );
}

export const STATUS_TONE: Record<string, Tone> = {
  open: "warn",
  actioned: "ok",
  dismissed: "quiet",
  pending: "warn",
  approved: "ok",
  rejected: "quiet",
  requested: "info",
  processing: "info",
  paid: "ok",
  successful: "ok",
  failed: "bad",
  expired: "quiet",
};

export function StatusPill({ status }: { status: string }) {
  return <Pill tone={STATUS_TONE[status] ?? "quiet"}>{status[0].toUpperCase() + status.slice(1)}</Pill>;
}

export function Avatar({ name, size }: { name: string; size?: "sm" | "lg" | "xl" }) {
  return (
    <span className={`avatar${size ? ` avatar-${size}` : ""}`} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

/** A user's name with their avatar, linking to their page. */
export function Person({ id, sub }: { id: string; sub?: ReactNode }) {
  const user = useUser(id);
  if (!user) return <span className="muted">Deleted account</span>;
  return (
    <span className="person">
      <Avatar name={user.name} size="sm" />
      <span>
        <Link to={`/users/${user.id}`} className="person-name">{user.name}</Link>
        {user.suspended && <span className="tag-bad"> · suspended</span>}
        {sub && <span className="person-sub">{sub}</span>}
      </span>
    </span>
  );
}

export function PageHead({ title, lead, children }: { title: string; lead?: string; children?: ReactNode }) {
  return (
    <header className="page-head">
      <div>
        <h1>{title}</h1>
        {lead && <p className="lead">{lead}</p>}
      </div>
      {children && <div className="page-head-actions">{children}</div>}
    </header>
  );
}

/** The top of a detail page: the way back, what this is, and its state. */
export function DetailHead({
  back, backLabel, eyebrow, title, status, children,
}: {
  back: string;
  backLabel: string;
  eyebrow?: ReactNode;
  title: ReactNode;
  status?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="detail-page-head">
      <Link to={back} className="back">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3L5 8l5 5" /></svg>
        {backLabel}
      </Link>
      <div className="detail-page-title">
        <div>
          {eyebrow && <p className="eyebrow-dark">{eyebrow}</p>}
          <h1>{title}</h1>
        </div>
        <div className="detail-page-status">
          {status}
          {children}
        </div>
      </div>
    </header>
  );
}

export function Tabs<T extends string>({
  value, onChange, options, label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { id: T; label: string; count?: number }[];
  label: string;
}) {
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="tab"
          className="tab"
          aria-selected={value === o.id}
          onClick={() => onChange(o.id)}
        >
          {o.label}
          {o.count !== undefined && <span className="tab-count">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** A table row that opens a detail page. The first cell also holds a real
 * link, so keyboard and screen-reader users get the same thing. */
export function RowLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <tr
      className="click"
      onClick={(e) => {
        // Buttons, links and dialogs inside the row do their own thing.
        if ((e.target as HTMLElement).closest("a, button, input, textarea, label, dialog")) return;
        navigate(to);
      }}
    >
      {children}
    </tr>
  );
}

export interface Step {
  at?: string;
  label: ReactNode;
  tone: Tone;
  note?: ReactNode;
}

export function Timeline({ steps }: { steps: Step[] }) {
  return (
    <ol className="timeline">
      {steps.map((s, i) => (
        <li key={i} className={`step step-${s.tone}`}>
          <span className="step-dot" aria-hidden="true" />
          <span className="step-body">
            <b>{s.label}</b>
            {s.at && <span className="muted small"> · {dateTime(s.at)}</span>}
            {s.note && <span className="step-note">{s.note}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="facts">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function NotFound({ what, back, backLabel }: { what: string; back: string; backLabel: string }) {
  return (
    <div className="page">
      <DetailHead back={back} backLabel={backLabel} title={`No such ${what}`} />
      <Empty>It may have been removed, or the link is wrong.</Empty>
    </div>
  );
}

export const PAGE_SIZE = 25;

/** One page of `rows`. Goes back to page 1 when `resetKey` changes (a filter). */
export function usePaged<T>(rows: T[], resetKey: string, size = PAGE_SIZE) {
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [resetKey]);
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(page, pages);
  return {
    rows: rows.slice((current - 1) * size, current * size),
    pager: <Pager page={current} pages={pages} total={rows.length} size={size} onPage={setPage} />,
  };
}

export function Pager({ page, pages, total, size, onPage }: { page: number; pages: number; total: number; size: number; onPage: (p: number) => void }) {
  if (total === 0) return null;
  const from = (page - 1) * size + 1;
  const to = Math.min(total, page * size);
  // First, last, and two either side of the current page.
  const nums = [...new Set([1, page - 2, page - 1, page, page + 1, page + 2, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  return (
    <nav className="pager" aria-label="Pages">
      <span className="muted small">{from}–{to} of {total}</span>
      <div className="pager-buttons">
        <button type="button" className="page-btn" disabled={page === 1} onClick={() => onPage(page - 1)} aria-label="Previous page">‹</button>
        {nums.map((n, i) => (
          <span key={n} className="pager-group">
            {i > 0 && n - nums[i - 1] > 1 && <span className="muted" aria-hidden="true">…</span>}
            <button type="button" className={`page-btn${n === page ? " on" : ""}`} aria-current={n === page ? "page" : undefined} onClick={() => onPage(n)}>
              {n}
            </button>
          </span>
        ))}
        <button type="button" className="page-btn" disabled={page === pages} onClick={() => onPage(page + 1)} aria-label="Next page">›</button>
      </div>
    </nav>
  );
}
