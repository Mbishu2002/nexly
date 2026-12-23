import { MessagesSplit, ThreadList } from "../components/ThreadList";
import { TabHeader } from "../components/ui";
import { useWide } from "../lib/hooks";
import { useI18n } from "../lib/i18n";

/* The thread list. Phones: the list, and a conversation opens at /chat/:id
 * full height. Large screens: list and conversation side by side. */
export default function Messages() {
  const { t } = useI18n();
  const wide = useWide();

  if (wide) return <MessagesSplit />;

  return (
    <div className="screen screen-narrow">
      <TabHeader title={t("messages", "title")} />
      <div className="content">
        <ThreadList />
      </div>
    </div>
  );
}
