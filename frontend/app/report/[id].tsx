import { useLocalSearchParams } from "expo-router";
import { ReportForm } from "@/components/ReportForm";

export default function ReportLesson() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ReportForm source={{ kind: "session", id }} fallback="/lessons" />;
}
