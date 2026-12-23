/* The app's UI kit (frontend/components/ui.tsx and Screen.tsx), rebuilt on
 * DOM + CSS with the same tokens, so screens read the same as on the phone. */

import { useState } from "react";
import type { QueryState } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { back, Link } from "../lib/router";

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

/** A surface. With `to` or `onClick` the whole card is the hit target. */
export function Card({
  children,
  className,
  to,
  onClick,
  flat,
}: {
  children: React.ReactNode;
  className?: string;
  to?: string;
  onClick?: () => void;
  flat?: boolean;
}) {
  const cls = `card${flat ? " card-flat" : ""}${to || onClick ? " card-link" : ""}${className ? ` ${className}` : ""}`;
  if (to) {
    return (
      <Link to={to} className={cls}>
        {children}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" className={cls} onClick={onClick}>
        {children}
      </button>
    );
  }
  return <div className={cls}>{children}</div>;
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

export function SectionHeader({ title, trailing, level = 2 }: { title: string; trailing?: React.ReactNode; level?: 2 | 3 }) {
  const H = level === 2 ? "h2" : "h3";
  return (
    <div className="section-header">
      <H className="t-heading">{title}</H>
      {trailing ? <span className="t-label muted">{trailing}</span> : null}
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

/** Children render once data has arrived; one loading and error look. */
export function Loader<T>({ query, children }: { query: QueryState<T>; children: (data: T) => React.ReactNode }) {
  const { t } = useI18n();
  if (query.error) {
    return (
      <div className="center-state" role="alert">
        <Icon name="cloud-off" size={30} />
        <p className="t-label">{t("common", "error")}</p>
        <button type="button" className="retry" onClick={query.refetch}>
          <Icon name="refresh" size={16} />
          {t("common", "retry")}
        </button>
      </div>
    );
  }
  if (query.loading && query.data === undefined) {
    return (
      <div className="center-state" aria-live="polite">
        <span className="spinner" aria-hidden="true" />
        <p className="t-micro">{t("common", "loading")}</p>
      </div>
    );
  }
  if (query.data === undefined) return null;
  return <>{children(query.data)}</>;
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

/** A pinned action bar at the bottom of a screen. */
export function Footer({ children }: { children: React.ReactNode }) {
  return (
    <div className="footer-bar">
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
  tone?: "tertiary" | "primary";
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
