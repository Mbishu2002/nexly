import { useWide } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { useWebT } from "../lib/webStrings";
import { Link } from "../lib/router";
import { Icon, LocaleToggle } from "./ui";

/** "Nexly · Teacher" bar on the teacher tabs (phones; large screens have the
 *  top bar). `title`, when given, is the page's one title; pages with their
 *  own heading (Schedule's greeting, Earnings) leave it out. */
export function TeacherHeader({ title }: { title?: string }) {
  const wide = useWide();
  const { t } = useI18n();
  const w = useWebT();
  const heading = title ? (
    <header className="tabheader">
      <h1 className="t-title">{title}</h1>
    </header>
  ) : null;
  if (wide) return heading;
  return (
    <>
    <header className="tabheader gap-md">
      <span className="brand c-on-surface gap-sm">
        <img src="/mark.png" alt="" style={{ height: 22 }} />
        <span className="t-subheading">Nexly</span>
        <span className="brand-tag">{w("teacherTag")}</span>
      </span>
      <span className="grow" />
      <LocaleToggle />
      <Link to="/settings/notifications" className="icon-btn muted" aria-label={t("profile", "settingNotifications")}>
        <Icon name="notifications" size={21} />
      </Link>
    </header>
    {heading}
    </>
  );
}
