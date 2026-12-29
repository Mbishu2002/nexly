import { useLocalSearchParams } from "expo-router";
import { ReportForm } from "@/components/ReportForm";

export default function ReportChat() {
  const { thread } = useLocalSearchParams<{ thread: string }>();
  return <ReportForm source={{ kind: "thread", id: thread }} fallback={`/chat/${thread}`} />;
}
