import { useEffect } from "react";
import { Redirect, usePathname } from "expo-router";
import { AppTabs } from "@/components/AppTabs";
import { api, useQuery } from "@/hooks/useApi";
import { useI18n } from "@/lib/i18n";
import { rememberSpace } from "@/lib/space";

export default function TeacherTabs() {
  const { t } = useI18n();
  const path = usePathname();
  const me = useQuery((o) => api.getStudent(o));
  const threads = useQuery((o) => api.listThreads(o), [path], { keep: true });
  const unread = (threads.data ?? []).reduce((n, x) => n + (x.unread ?? 0), 0);
  // These tabs are for teachers; anyone else is shown how to apply.
  const stranger = me.data?.isTeacher === false;
  useEffect(() => {
    if (me.data?.isTeacher) rememberSpace("teacher");
  }, [me.data?.isTeacher]);
  if (stranger) return <Redirect href="/apply" />;

  return (
    <AppTabs
      who={me.data ? { name: me.data.name, avatar: me.data.avatar ?? undefined } : undefined}
      tabs={[
        { name: "schedule", title: t("tabs", "planning"), icon: "calendar-today" },
        { name: "roster", title: t("tabs", "learners"), icon: "group" },
        { name: "inbox", title: t("tabs", "messages"), icon: "chat-bubble", badge: unread },
        { name: "earnings", title: t("tabs", "revenue"), icon: "payments" },
        { name: "me", title: t("tabs", "profile"), icon: "person" },
      ]}
    />
  );
}
