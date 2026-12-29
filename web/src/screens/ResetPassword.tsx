import { useState } from "react";
import { errorText } from "@shared/errors";
import { AuthFrame } from "../components/AuthFrame";
import { Button, ErrorNote } from "../components/ui";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { homePath } from "../lib/home";
import { useMutation } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { navigate } from "../lib/router";

/* Opened from the email. The token sits after the # so it never reaches a
 * server log, and leaves the address bar once it has been used. */
export default function ResetPassword() {
  const { t, locale } = useI18n();
  const { signIn } = useAuth();
  const [token] = useState(() => location.hash.slice(1));
  const [password, setPassword] = useState("");
  const reset = useMutation((input: { token: string; password: string }) => api.resetPassword(input));

  return (
    <AuthFrame title={t("auth", "resetTitle")} lead={t("auth", token ? "resetLead" : "resetBroken")}>
      {token ? (
        <form
          className="stack-form"
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            const session = await reset.run({ token, password });
            if (!session) return;
            await signIn(session.access_token);
            navigate(await homePath(), { replace: true });
          }}
        >
          <label className="field">
            <span className="label">{t("auth", "newPassword")}</span>
            <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" autoFocus />
            <span className="hint">{t("auth", "passwordHint")}</span>
          </label>
          {reset.error ? <ErrorNote>{errorText(reset.error, locale)}</ErrorNote> : null}
          <Button full type="submit" busy={reset.pending} disabled={password.length < 8} label={t("auth", "resetCta")} />
        </form>
      ) : null}
      {!token || reset.error ? <Button variant="link" className="self-start" label={t("auth", "newLink")} to="/forgot-password" /> : null}
    </AuthFrame>
  );
}
