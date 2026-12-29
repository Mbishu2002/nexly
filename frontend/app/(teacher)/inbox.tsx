import TeacherHeader from "@/components/TeacherHeader";
import { MessagesScreen } from "@/components/ThreadList";
import { useI18n } from "@/lib/i18n";

export default function Inbox() {
  const { t } = useI18n();
  return <MessagesScreen header={<TeacherHeader title={t("messages", "title")} />} />;
}
