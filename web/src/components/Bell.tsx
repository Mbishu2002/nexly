import { api } from "../lib/api";
import { useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { Link, useLocation } from "../lib/router";
import { Icon } from "./ui";

/** The way to the notification list, with a dot when something is new. */
export function Bell() {
  const { t } = useI18n();
  const { path } = useLocation();
  const me = useQuery((o) => api.getStudent(o), [path], { keep: true });
  const n = path === "/notifications" ? 0 : (me.data?.unreadNotifications ?? 0);
  const title = t("notifications", "title");
  return (
    <Link to="/notifications" className="icon-btn muted" aria-label={n ? `${title} (${n})` : title}>
      <Icon name="notifications" />
      {n ? <span className="bell-dot" aria-hidden="true" /> : null}
    </Link>
  );
}
