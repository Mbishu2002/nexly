import { useEffect, useId, useRef, useState } from "react";
import { Link } from "../lib/router";
import { Icon } from "./ui";

export type MenuItem = { label: string; icon: string; to?: string; onClick?: () => void; danger?: boolean };

/** The three-dot button: the less used actions of a page. */
export function MoreMenu({ label, items }: { label: string; items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    const onDown = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  return (
    <div className="menu-wrap" ref={wrap}>
      <button ref={button} type="button" className="icon-btn muted" aria-label={label} aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
        <Icon name="more-vert" />
      </button>
      {open ? (
        <div className="menu" id={id}>
          {items.map((i) =>
            i.to ? (
              <Link key={i.label} to={i.to} onClick={() => setOpen(false)}>
                <Icon name={i.icon} size={22} />
                {i.label}
              </Link>
            ) : (
              <button
                key={i.label}
                type="button"
                className={`menu-item${i.danger ? " danger" : ""}`}
                onClick={() => {
                  setOpen(false);
                  i.onClick?.();
                }}
              >
                <Icon name={i.icon} size={22} />
                {i.label}
              </button>
            ),
          )}
        </div>
      ) : null}
    </div>
  );
}
