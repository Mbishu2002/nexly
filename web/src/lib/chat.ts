import { useState } from "react";
import { errorText } from "@shared/errors";
import { api } from "./api";
import { useAuth } from "./auth";
import { useI18n } from "./i18n";
import { navigate } from "./router";

/** Opens the conversation with a teacher, starting it if there is none. */
export function useOpenChat() {
  const { locale } = useI18n();
  const { status } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = async (teacherId: string) => {
    if (status === "signedOut") {
      navigate(`/sign-in?next=${encodeURIComponent(location.pathname)}`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const thread = await api.openThread(teacherId, { locale });
      navigate(`/chat/${thread.id}`);
    } catch (e) {
      setError(errorText(e, locale));
      setBusy(false);
    }
  };
  return { open, busy, error };
}
