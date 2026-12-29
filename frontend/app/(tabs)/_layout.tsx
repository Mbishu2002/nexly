import { useEffect } from "react";
import { usePathname } from "expo-router";
import { AppTabs } from "@/components/AppTabs";
import { api, useQuery } from "@/hooks/useApi";
import { useI18n } from "@/lib/i18n";
import { rememberSpace } from "@/lib/space";

export default function LearnerTabs() {
  const { t } = useI18n();
  const path = usePathname();
  const me = useQuery((o) => api.getStudent(o));
  // Refreshed as the learner moves around, so a read thread clears its count.
  const threads = useQuery((o) => api.listThreads(o), [path], { keep: true });
  const unread = (threads.data ?? []).reduce((n, x) => n + (x.unread ?? 0), 0);
  useEffect(() => rememberSpace("learner"), []);

  return (
    <AppTabs
      who={me.data ? { name: me.data.name, avatar: me.data.avatar ?? undefined } : undefined}
      tabs={[
        { name: "discover", title: t("tabs", "discover"), icon: "explore" },
        { name: "lessons", title: t("tabs", "lessons"), icon: "calendar-month" },
        { name: "messages", title: t("tabs", "messages"), icon: "chat-bubble", badge: unread },
        { name: "profile", title: t("tabs", "profile"), icon: "account-circle" },
      ]}
    />
  );
}
