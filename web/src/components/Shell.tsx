/* Navigation that follows the screen size.
 *
 * Phones and narrow windows get the app's bottom tab bar, on the tab screens
 * only (pushed screens are full height, as in the app). Large screens get a
 * top bar on every page: the logo on the left, and on the right one combined
 * button -- the user's avatar with a hamburger beside it -- that opens a
 * menu holding the same tabs. */

import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useQuery, useWide } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { Link, navigate } from "../lib/router";
import { useWebT } from "../lib/webStrings";
import { Avatar, Icon, LocaleToggle, type IconName } from "./ui";

export type Area = "learner" | "teacher";

type Tab = { to: string; icon: IconName; label: string; badge?: number };

function useTabs(area: Area, unread: number): Tab[] {
  const { t } = useI18n();
  return area === "learner"
    ? [
        { to: "/discover", icon: "explore", label: t("tabs", "discover") },
        { to: "/lessons", icon: "calendar-month", label: t("tabs", "lessons") },
        { to: "/messages", icon: "chat-bubble", label: t("tabs", "messages"), badge: unread || undefined },
        { to: "/profile", icon: "account-circle", label: t("tabs", "profile") },
      ]
    : [
        { to: "/schedule", icon: "calendar-today", label: t("tabs", "planning") },
        { to: "/roster", icon: "group", label: t("tabs", "learners") },
        { to: "/earnings", icon: "payments", label: t("tabs", "revenue") },
        { to: "/me", icon: "person", label: t("tabs", "profile") },
      ];
}

export function Shell({
  area,
  path,
  tabScreen,
  children,
}: {
  area: Area;
  path: string;
  /** A top-level tab: the bottom bar shows on narrow screens. */
  tabScreen: boolean;
  children: React.ReactNode;
}) {
  const wide = useWide();
  const w = useWebT();
  // Unread count for the Messages badge; refreshed as the user moves around.
  const threads = useQuery((o) => (area === "learner" ? api.listThreads(o) : Promise.resolve([])), [area, path]);
  const unread = (threads.data ?? []).reduce((n, x) => n + (x.unread ?? 0), 0);
  const tabs = useTabs(area, unread);
  const bottomBar = !wide && tabScreen;

  return (
    <div className={`app${bottomBar ? " has-tabbar" : ""}`}>
      <a className="skip" href="#main">
        {w("skip")}
      </a>
      {wide ? <TopBar area={area} path={path} tabs={tabs} /> : null}
      <main id="main" className="main">
        {children}
      </main>
      {bottomBar ? (
        <nav className="tabbar" aria-label={w("menu")}>
          {tabs.map((tab) => {
            const on = path === tab.to;
            return (
              <Link key={tab.to} to={tab.to} aria-current={on ? "page" : undefined} replace>
                <Icon name={tab.icon} size={22} />
                {tab.label}
                {tab.badge ? <span className="tab-badge">{tab.badge}</span> : null}
              </Link>
            );
          })}
        </nav>
      ) : null}
    </div>
  );
}

function TopBar({ area, path, tabs }: { area: Area; path: string; tabs: Tab[] }) {
  const { t } = useI18n();
  const w = useWebT();
  const { signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  const student = useQuery((o) => api.getStudent(o), []);
  // Teachers can also learn; the menu offers the other space when it exists.
  const teacher = useQuery((o) => api.getTeacherProfile(o).catch(() => null), []);
  const name = area === "teacher" ? teacher.data?.name ?? student.data?.name : student.data?.name;

  // Escape and a click outside close the menu; focus returns to the button.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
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

  useEffect(() => setOpen(false), [path]);

  const anyBadge = tabs.some((tab) => tab.badge);
  const home = area === "teacher" ? "/schedule" : "/discover";

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link to={home} className="brand" aria-label="Nexly">
          <img src="/mark.png" alt="" />
          <span className="wordmark" aria-hidden="true">
            <b>N</b>exly
          </span>
          {area === "teacher" ? <span className="brand-tag">{w("teacherTag")}</span> : null}
        </Link>
        {/* Spacer: the page says where you are with its own title. */}
        <span className="topbar-title" aria-hidden="true" />
        <div className="topbar-end">
          <LocaleToggle />
          <Link to="/settings/notifications" className="icon-btn muted" aria-label={t("profile", "settingNotifications")}>
            <Icon name="notifications" />
          </Link>
          <div className="menu-wrap" ref={wrap}>
            <button
              ref={button}
              type="button"
              className="menu-btn"
              aria-haspopup="true"
              aria-expanded={open}
              aria-label={w("menu")}
              onClick={() => setOpen((v) => !v)}
            >
              <Avatar name={name || "?"} size={32} />
              <Icon name={open ? "close" : "menu"} size={22} />
              {anyBadge && !open ? <span className="menu-dot" aria-hidden="true" /> : null}
            </button>
            {open ? (
              <nav className="menu" aria-label={w("menu")}>
                {name ? (
                  <div className="menu-head">
                    <Avatar name={name} size={40} />
                    <div className="grow">
                      <div className="t-subheading clamp1">{name}</div>
                      {area === "learner" && student.data ? (
                        <div className="t-caption muted">
                          {student.data.passCredits} {w("credits")}
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : null}
                {tabs.map((tab) => (
                  <Link key={tab.to} to={tab.to} aria-current={path === tab.to ? "page" : undefined}>
                    <Icon name={tab.icon} size={22} />
                    {tab.label}
                    {tab.badge ? <span className="menu-badge">{tab.badge}</span> : null}
                  </Link>
                ))}
                <div className="menu-sep" role="separator" />
                {area === "learner" ? (
                  <Link to="/pass">
                    <Icon name="confirmation-number" size={22} />
                    {w("buyCredits")}
                  </Link>
                ) : null}
                {area === "learner" && teacher.data ? (
                  <Link to="/schedule">
                    <Icon name="school" size={22} />
                    {w("teacherSpace")}
                  </Link>
                ) : null}
                {area === "teacher" ? (
                  <Link to="/discover">
                    <Icon name="explore" size={22} />
                    {w("learnerSpace")}
                  </Link>
                ) : null}
                <Link to="/settings/account">
                  <Icon name="settings" size={22} />
                  {w("settings")}
                </Link>
                <Link to="/settings/help">
                  <Icon name="help-outline" size={22} />
                  {w("help")}
                </Link>
                <button
                  type="button"
                  className="menu-item"
                  onClick={async () => {
                    await signOut();
                    navigate("/sign-in", { replace: true });
                  }}
                >
                  <Icon name="logout" size={22} />
                  {w("signOut")}
                </button>
              </nav>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
}
