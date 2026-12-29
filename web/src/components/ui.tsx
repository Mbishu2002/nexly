/* The app's UI kit (frontend/components/ui.tsx and Screen.tsx), rebuilt on
 * DOM + CSS with the same tokens, so screens read the same as on the phone. */

import { useEffect, useRef, useState } from "react";
import { dayParts } from "@shared/dates";
import { errorKind, errorText } from "@shared/errors";
import type { QueryState } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { back, Link } from "../lib/router";
import { Skeleton, type SkeletonShape } from "./Skeleton";

export type IconName = string;

/** A Material Icons glyph. Names follow the app (`arrow-back`), which the
 *  icon font spells with underscores. */
export function Icon({
  name,
  size = 22,
  color,
  className,
  label,
}: {
  name: IconName;
  size?: number;
  color?: string;
  className?: string;
  label?: string;
}) {
  return (
    <span
      className={`mi${className ? ` ${className}` : ""}`}
      style={{ fontSize: size, color }}
      aria-hidden={label ? undefined : true}
      role={label ? "img" : undefined}
      aria-label={label}
    >
      {name.replace(/-/g, "_")}
    </span>
  );
}

type Tone = "neutral" | "primary" | "secondary" | "tertiary";

export function Chip({
  label,
  selected,
  onClick,
  icon,
  tone = "neutral",
}: {
  label: string;
  selected?: boolean;
  onClick?: () => void;
  icon?: IconName;
  tone?: Tone;
}) {
  const cls = `chip chip-${selected ? "selected" : tone}`;
  const body = (
    <>
      {icon ? <Icon name={icon} size={13} /> : null}
      <span>{label}</span>
    </>
  );
  if (!onClick) return <span className={cls}>{body}</span>;
  return (
    <button type="button" className={`${cls} chip-btn`} aria-pressed={selected} onClick={onClick}>
      {body}
    </button>
  );
}

type BtnProps = {
  label: string;
  icon?: IconName;
  variant?: "filled" | "tonal" | "outlined" | "text" | "danger" | "link";
  /** md (48px) for page actions; sm (40px) inside rows. */
  size?: "md" | "sm";
  full?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  to?: string;
  type?: "button" | "submit";
  className?: string;
  busy?: boolean;
};

export function Button({ label, icon, variant = "filled", size = "md", full, disabled, onClick, to, type = "button", className, busy }: BtnProps) {
  const cls = `btn btn-${variant}${size === "sm" ? " btn-sm" : ""}${full ? " btn-full" : ""}${className ? ` ${className}` : ""}`;
  const body = (
    <>
      {busy ? <span className="spinner spinner-sm" aria-hidden="true" /> : icon ? <Icon name={icon} size={18} /> : null}
      <span>{label}</span>
    </>
  );
  if (to && !disabled) {
    return (
      <Link to={to} className={cls}>
        {body}
      </Link>
    );
  }
  return (
    <button type={type} className={cls} disabled={disabled || busy} onClick={onClick}>
      {body}
    </button>
  );
}

export function Avatar({ name, size = 48, uri }: { name: string; size?: number; uri?: string }) {
  const [failed, setFailed] = useState(false);
  const initials = name
    .replace(/^Dr\.\s*/, "")
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0] ?? "")
    .join("")
    .toUpperCase();
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.34 }}>
      <span aria-hidden={uri && !failed ? true : undefined}>{initials || "?"}</span>
      {uri && !failed ? <img src={uri} alt={name} onError={() => setFailed(true)} /> : null}
    </span>
  );
}

export function Rating({ value, count }: { value: number; count: number }) {
  return (
    <span className="rating">
      <Icon name="star" size={15} color="var(--secondary-container)" />
      <strong>{value.toFixed(2).replace(/\.00$/, ".0")}</strong>
      <span className="muted">({count})</span>
    </span>
  );
}

export function ProgressBar({ value }: { value: number }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div className="track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className="fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Empty({ icon, children }: { icon: IconName; children: React.ReactNode }) {
  return (
    <div className="empty">
      <Icon name={icon} size={30} />
      <p className="t-label">{children}</p>
    </div>
  );
}

/** Children render once data has arrived; one loading and error look. A
 *  failed refetch keeps the data already on screen. */
export function Loader<T>({
  query,
  children,
  bar,
  skeleton = "rows",
  page = false,
}: {
  query: QueryState<T>;
  children: (data: T) => React.ReactNode;
  /** The placeholder that matches what is loading. */
  skeleton?: SkeletonShape;
  /** The loader stands in for a whole page body, gutters included. */
  page?: boolean;
  /** The page's back bar, for pages that draw their own once loaded: there
   *  is a way out while loading and after a failure. */
  bar?: React.ReactNode;
}) {
  const { t, locale } = useI18n();
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.error) {
    const kind = errorKind(query.error);
    return (
      <>
        {bar}
        <div className="center-state" role="alert">
          <Icon name={kind === "missing" ? "search-off" : kind === "offline" ? "wifi-off" : "error-outline"} size={30} />
          <p className="t-body">{errorText(query.error, locale)}</p>
          {kind === "missing" ? null : <Button variant="link" label={t("common", "retry")} onClick={query.refetch} />}
        </div>
      </>
    );
  }
  return (
    <>
      {bar}
      <Skeleton shape={skeleton} page={page} />
    </>
  );
}

/** One list row: [lead] title / meta [trailing]. With `to` or `onClick` the
 *  whole row is the hit target and gets a chevron. */
export function Row({
  lead,
  title,
  meta,
  trailing,
  to,
  onClick,
  selected,
}: {
  lead?: React.ReactNode;
  title: React.ReactNode;
  /** One or two short lines under the title. */
  meta?: React.ReactNode;
  trailing?: React.ReactNode;
  to?: string;
  onClick?: () => void;
  selected?: boolean;
}) {
  const cls = `list-row entry-row${selected ? " on" : ""}`;
  const body = (
    <>
      {lead}
      <span className="grow stack-sm gap-2xs">
        <span className="t-subheading">{title}</span>
        {meta ? <span className="t-label muted">{meta}</span> : null}
      </span>
      {trailing ?? (to || onClick ? <Icon name="chevron-right" size={20} color="var(--outline)" /> : null)}
    </>
  );
  if (to) return <Link to={to} className={cls}>{body}</Link>;
  if (onClick) return <button type="button" className={cls} onClick={onClick}>{body}</button>;
  return <div className={cls}>{body}</div>;
}

/** A titled part of a page. `action` is a text action, never decoration. */
export function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section>
      <div className="section-header">
        <h2 className="t-heading">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Something to notice now: an error, a pending payment, a result. One per
 *  page at most, and never a frame around a section. */
export function Callout({
  icon,
  tone = "neutral",
  children,
  action,
}: {
  icon: IconName;
  tone?: "neutral" | "good" | "error";
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className={`well row${tone === "good" ? " well-tertiary" : tone === "error" ? " well-error" : ""}`} role={tone === "error" ? "alert" : "status"}>
      <Icon name={icon} size={20} />
      <span className="t-label grow">{children}</span>
      {action}
    </div>
  );
}

/** A state worth saying, as text with a dot. Say nothing for the normal one. */
export function Status({ label, tone = "good" }: { label: string; tone?: "good" | "soon" | "error" | "neutral" }) {
  return <span className={`status status-${tone}`}>{label}</span>;
}

/** Radio options with the keyboard behaviour people expect: one Tab stop,
 *  arrow keys move the choice. Children are elements with role="radio". */
export function RadioGroup({ label, className, children }: { label?: string; className?: string; children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const options = () => Array.from(root.current?.querySelectorAll<HTMLElement>('[role="radio"]:not(:disabled)') ?? []);
  useEffect(() => {
    const all = options();
    const stop = all.find((o) => o.getAttribute("aria-checked") === "true") ?? all[0];
    for (const o of all) o.tabIndex = o === stop ? 0 : -1;
  });
  return (
    <div
      ref={root}
      className={className}
      role="radiogroup"
      aria-label={label}
      onKeyDown={(e) => {
        const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
        if (!step) return;
        const all = options();
        const at = all.indexOf(document.activeElement as HTMLElement);
        if (at < 0) return;
        e.preventDefault();
        const next = all[(at + step + all.length) % all.length];
        next.focus();
        next.click();
      }}
    >
      {children}
    </div>
  );
}

/** Asks before something that cannot be taken back. */
export function ConfirmDialog({
  open,
  title,
  body,
  confirm,
  keep,
  busy,
  error,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  body: React.ReactNode;
  confirm: string;
  keep: string;
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) ref.current?.showModal();
    else ref.current?.close();
  }, [open]);
  return (
    <dialog ref={ref} className="dialog" aria-labelledby="confirm-title" onClose={onClose}>
      <h2 id="confirm-title" className="t-heading">{title}</h2>
      <div className="t-body muted">{body}</div>
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      <div className="dialog-actions">
        <Button variant="link" className="quiet" label={keep} onClick={onClose} />
        <Button variant="danger" busy={busy} label={confirm} onClick={onConfirm} />
      </div>
    </dialog>
  );
}

/** A date at the start of a row: "FRI" over "25". */
export function DateBadge({ iso, strong }: { iso: string; strong?: boolean }) {
  const { locale } = useI18n();
  const { weekday, day } = dayParts(iso, locale);
  return (
    <span className={`date-badge${strong ? " strong" : ""}`} aria-hidden="true">
      <span className="t-micro">{weekday}</span>
      <span className="t-title num">{day}</span>
    </span>
  );
}

/** The FR/EN switch. */
export function LocaleToggle() {
  const { locale, setLocale } = useI18n();
  return (
    <div className="seg" role="group" aria-label="Langue / Language">
      {(["fr", "en"] as const).map((l) => (
        <button key={l} type="button" lang={l} aria-pressed={locale === l} className={locale === l ? "on" : ""} onClick={() => setLocale(l)}>
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

/** The back-arrow header of every pushed screen. */
export function AppBar({
  title,
  trailing,
  close,
  fallback,
  children,
}: {
  title?: React.ReactNode;
  trailing?: React.ReactNode;
  close?: boolean;
  /** Where back goes when this page was opened directly. */
  fallback?: string;
  children?: React.ReactNode;
}) {
  const { t } = useI18n();
  return (
    <header className="appbar">
      <button type="button" className="icon-btn" onClick={() => back(fallback)} aria-label={close ? t("common", "close") : t("common", "back")}>
        <Icon name={close ? "close" : "arrow-back"} />
      </button>
      {children ?? <h1 className="t-subheading appbar-title">{title}</h1>}
      {trailing}
    </header>
  );
}

/** The header of a top-level tab screen. */
export function TabHeader({ title, children }: { title: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="tabheader">
      <h1 className="t-title">{title}</h1>
      <div className="tabheader-end">{children}</div>
    </header>
  );
}

/** A page's main action: pinned to the bottom on phones, after the content on
 *  large screens. */
export function Footer({ children }: { children: React.ReactNode }) {
  return (
    <div className="footer-bar inline-wide">
      <div className="footer-inner">{children}</div>
    </div>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} className="switch" onClick={() => onChange(!checked)}>
      <span />
    </button>
  );
}

export function ErrorNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="error-note" role="alert">
      <Icon name="error-outline" size={16} />
      <span>{children}</span>
    </p>
  );
}

export function Success({
  icon,
  tone = "tertiary",
  title,
  body,
  children,
}: {
  icon: React.ReactNode;
  tone?: "tertiary" | "primary" | "error" | "none";
  title: string;
  body?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="success">
      <div className={`success-icon success-${tone}`}>{icon}</div>
      <h1 className="t-title">{title}</h1>
      {body ? <div className="t-body muted">{body}</div> : null}
      <div className="success-actions">{children}</div>
    </div>
  );
}
