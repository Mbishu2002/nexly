import { useAuth } from "../lib/auth";
import { lastSpace } from "../lib/home";
import { useWide } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { Link, useLocation } from "../lib/router";
import { AppBar } from "./ui";

/** A settings page. Large screens keep the list of settings beside it. */
export function SettingsPage({ title, children }: { title: string; children: React.ReactNode }) {
  const wide = useWide();
  const { t } = useI18n();
  const { path } = useLocation();
  const { status } = useAuth();
  const items = [
    { to: "/settings/account", label: t("settings", "accountTitle") },
    { to: "/settings/timezone", label: t("settings", "timezoneTitle") },
    { to: "/settings/notifications", label: t("settings", "notificationsTitle") },
    { to: "/settings/blocked", label: t("blocked", "title") },
    { to: "/settings/help", label: t("settings", "helpTitle") },
  ];

  if (!wide) {
    return (
      <div className="screen screen-narrow">
        <AppBar title={title} fallback={lastSpace() === "teacher" ? "/me" : "/profile"} />
        {children}
      </div>
    );
  }
  // The help page is public: signed out, there are no settings to list.
  const signedIn = status === "signedIn";
  return (
    <div className={`screen${signedIn ? " settings" : " screen-narrow"}`}>
      {signedIn ? (
        <nav className="settings-nav" aria-label={t("profile", "settings")}>
          {items.map((i) => (
            <Link key={i.to} to={i.to} replace className="list-row" aria-current={path === i.to ? "page" : undefined}>
              {i.label}
            </Link>
          ))}
        </nav>
      ) : null}
      <div className="settings-main">
        <h1 className="t-title">{title}</h1>
        {children}
      </div>
    </div>
  );
}
