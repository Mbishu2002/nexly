import { useState } from "react";
import { errorText } from "@shared/errors";
import { AuthFrame } from "../components/AuthFrame";
import { Button, ErrorNote } from "../components/ui";
import { api } from "../lib/api";
import { useMutation } from "../lib/hooks";
import { useI18n } from "../lib/i18n";

/* Asks for a reset link. The answer is the same whether or not the address
 * has an account. */
export default function ForgotPassword() {
  const { t, fill, locale } = useI18n();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const send = useMutation(async (address: string) => {
    await api.forgotPassword({ email: address });
    return true;
  });

  return (
    <AuthFrame
      title={t("auth", sent ? "forgotSentTitle" : "forgotTitle")}
      lead={sent ? fill(t("auth", "forgotSentBody"), { email: email.trim() }) : t("auth", "forgotLead")}
    >
      {sent ? null : (
        <form
          className="stack-form"
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            if (await send.run(email.trim())) setSent(true);
          }}
        >
          <label className="field">
            <span className="label">{t("auth", "email")}</span>
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" autoFocus />
          </label>
          {send.error ? <ErrorNote>{errorText(send.error, locale)}</ErrorNote> : null}
          <Button full type="submit" busy={send.pending} disabled={!email.includes("@")} label={t("auth", "forgotCta")} />
        </form>
      )}
      <Button variant="link" className="self-start" label={t("auth", "backToSignIn")} to="/sign-in" />
    </AuthFrame>
  );
}
