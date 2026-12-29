import { useState } from "react";
import { useRouter } from "expo-router";
import { AuthFrame } from "@/components/AuthFrame";
import { Button, ErrorNote, Field } from "@/components/ui";
import { api, useMutation } from "@/hooks/useApi";
import { errorText } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";

/* Asks for a reset link. The answer is the same whether or not the address
 * has an account. The link itself opens the website. */
export default function ForgotPassword() {
  const { t, fill, locale } = useI18n();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const send = useMutation(async (address: string) => {
    await api.forgotPassword({ email: address });
    return true;
  });
  const submit = async () => {
    if (email.includes("@") && (await send.run(email.trim()))) setSent(true);
  };

  return (
    <AuthFrame title={t("auth", sent ? "forgotSentTitle" : "forgotTitle")} lead={sent ? fill(t("auth", "forgotSentBody"), { email: email.trim() }) : t("auth", "forgotLead")}>
      {sent ? null : (
        <>
          <Field label={t("auth", "email")} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" autoFocus onSubmitEditing={submit} />
          {send.error ? <ErrorNote>{errorText(send.error, locale)}</ErrorNote> : null}
          <Button full busy={send.pending} disabled={!email.includes("@")} label={t("auth", "forgotCta")} onPress={submit} />
        </>
      )}
      <Button variant="text" label={t("auth", "backToSignIn")} onPress={() => router.dismissTo("/sign-in")} />
    </AuthFrame>
  );
}
