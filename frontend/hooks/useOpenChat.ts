import { useState } from "react";
import { useRouter } from "expo-router";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";

/** Opens the conversation with a teacher, starting it if there is none. */
export function useOpenChat() {
  const { locale } = useI18n();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = async (teacherId: string) => {
    setBusy(true);
    setError(null);
    try {
      const thread = await api.openThread(teacherId, { locale });
      router.push(`/chat/${thread.id}`);
    } catch (e) {
      setError(errorText(e, locale));
    } finally {
      setBusy(false);
    }
  };
  return { open, busy, error };
}
