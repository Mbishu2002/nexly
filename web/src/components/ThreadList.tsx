/* The conversation list: the Messages tab on phones, the left pane of the
 * two-pane messages view on large screens. */

import { api } from "../lib/api";
import { useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { Link } from "../lib/router";
import { useWebT } from "../lib/webStrings";
import { Avatar, Empty, Icon, Loader } from "./ui";

export function ThreadList({ activeId }: { activeId?: string }) {
  const { t } = useI18n();
  // Refetched when the open conversation changes, so its unread badge clears.
  const query = useQuery((o) => api.listThreads(o), [activeId], { keep: true });

  return (
    <Loader query={query}>
      {(list) =>
        list.length === 0 ? (
          <Empty icon="forum">{t("messages", "empty")}</Empty>
        ) : (
          <nav className="inbox" aria-label={t("messages", "title")}>
            {list.map((x) => {
              const active = x.id === activeId;
              return (
                <Link
                  key={x.id}
                  to={`/chat/${x.id}`}
                  className={`inbox-row${active ? " on" : ""}`}
                  aria-current={active ? "page" : undefined}
                >
                  <Avatar name={x.name} uri={x.avatar} size={48} />
                  <span className="grow stack-sm gap-xs">
                    <span className="row">
                      <span className={`t-subheading grow clamp1${x.unread ? " bold" : ""}`}>{x.name}</span>
                      <span className={`t-caption${x.unread ? " c-primary bold" : " muted"}`}>{x.time}</span>
                    </span>
                    <span className="row">
                      <span className="t-caption muted grow clamp1">{x.preview}</span>
                      {x.unread ? (
                        <span className="count-badge" aria-label={`${x.unread}`}>
                          {x.unread}
                        </span>
                      ) : null}
                    </span>
                  </span>
                </Link>
              );
            })}
          </nav>
        )
      }
    </Loader>
  );
}

/** Large screens: the list on the left, the open conversation on the
 *  right, as in a desktop messenger. With none open, a placeholder. */
export function MessagesSplit({ activeId, children }: { activeId?: string; children?: React.ReactNode }) {
  const { t } = useI18n();
  const w = useWebT();
  return (
    <div className="messages-split">
      <aside className="messages-list">
        <header className="messages-list-head">
          <h1 className="t-title">{t("messages", "title")}</h1>
        </header>
        <div className="messages-list-body">
          <ThreadList activeId={activeId} />
        </div>
      </aside>
      <section className="messages-pane">
        {children ?? (
          <div className="messages-empty">
            <Icon name="forum" size={48} color="var(--outline)" />
            <h2 className="t-heading">{w("pickConversation")}</h2>
            <p className="t-label muted">{w("pickConversationHint")}</p>
          </div>
        )}
      </section>
    </div>
  );
}
