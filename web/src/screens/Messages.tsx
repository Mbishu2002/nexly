import { Avatar, Card, Empty, Loader, TabHeader } from "../components/ui";
import { api } from "../lib/api";
import { useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { Link } from "../lib/router";

/* The thread list. A conversation opens at /chat/:id, full height. */
export default function Messages() {
  const { t } = useI18n();
  const query = useQuery((o) => api.listThreads(o));

  return (
    <div className="screen screen-narrow">
      <TabHeader title={t("messages", "title")} />
      <div className="content">
        <Loader query={query}>
          {(list) =>
            list.length === 0 ? (
              <Empty icon="forum">{t("messages", "empty")}</Empty>
            ) : (
              <Card className="list">
                {list.map((x) => (
                  <Link key={x.id} to={`/chat/${x.id}`} className="list-row">
                    <Avatar name={x.name} uri={x.avatar} size={48} />
                    <span className="grow stack-sm" style={{ gap: 4 }}>
                      <span className="row">
                        <span className={`t-subheading grow clamp1${x.unread ? " bold" : ""}`}>{x.name}</span>
                        <span className="t-caption muted">{x.time}</span>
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
                ))}
              </Card>
            )
          }
        </Loader>
      </div>
    </div>
  );
}
