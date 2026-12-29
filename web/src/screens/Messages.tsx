import { useEffect } from "react";
import { MessagesSplit, ThreadList } from "../components/ThreadList";
import { TabHeader } from "../components/ui";
import { api } from "../lib/api";
import { useQuery, useWide } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { navigate } from "../lib/router";

/* The conversations. Phones: the list, and one opens at /chat/:id full
 * height. Large screens: list and conversation side by side, starting with
 * the latest. */
export default function Messages() {
  const { t } = useI18n();
  const wide = useWide();
  const threads = useQuery((o) => api.listThreads(o));
  const latest = threads.data?.[0]?.id;
  useEffect(() => {
    if (wide && latest) navigate(`/chat/${latest}`, { replace: true });
  }, [wide, latest]);

  if (wide) return <MessagesSplit>{latest || threads.loading ? <div className="chat-pane" /> : undefined}</MessagesSplit>;

  return (
    <div className="screen screen-narrow">
      <TabHeader title={t("messages", "title")} />
      <div className="content">
        <ThreadList />
      </div>
    </div>
  );
}
