import { useEffect, useState } from "react";
import { errorText } from "@shared/errors";
import { AuthFrame, LegalLinks } from "../components/AuthFrame";
import { GOOGLE_CLIENT_ID, GoogleButton } from "../components/GoogleButton";
import { Button, ErrorNote } from "../components/ui";
import { api, ApiError, type AuthToken } from "../lib/api";
import { useAuth } from "../lib/auth";
import { homePath } from "../lib/home";
import { useI18n } from "../lib/i18n";
import { safeNext } from "../lib/next";
import { navigate } from "../lib/router";
import type { ScreenProps } from "../lib/screen";

/* Sign in, or create an account with email and password -- the same account
 * as the app. `?next=` brings the visitor back to where they were going. */
export default function SignIn({ query }: ScreenProps) {
  const { t, locale } = useI18n();
  const { signIn, status } = useAuth();
  const next = safeNext(query.get("next"));

  const [signingUp, setSigningUp] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Signed in (here or in another tab): go on.
  useEffect(() => {
    if (status !== "signedIn") return;
    if (next) navigate(next, { replace: true });
    else void homePath().then((to) => navigate(to, { replace: true }));
  }, [status, next]);

  const run = async (request: () => Promise<AuthToken>) => {
    setBusy(true);
    setError(null);
    try {
      await signIn((await request()).access_token);
    } catch (e) {
      // A refused sign-in is a 401, which elsewhere means an old session.
      const refused = e instanceof ApiError && (e.status === 401 || e.status === 403);
      setError(refused ? t("auth", "invalid") : errorText(e, locale));
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    void run(() =>
      signingUp
        ? api.register({ name: name.trim(), email: email.trim(), password }, { locale })
        : api.login({ email: email.trim(), password }, { locale }),
    );
  };

  const canSubmit = email.includes("@") && (signingUp ? name.trim().length > 0 && password.length >= 8 : password.length > 0);

  return (
    <AuthFrame title={t("auth", signingUp ? "signUpTitle" : "title")} lead={t("auth", signingUp ? "signUpLead" : "lead")}>
      <form className="stack-form" onSubmit={submit} noValidate>
        {signingUp ? (
          <label className="field">
            <span className="label">{t("auth", "name")}</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={120} />
          </label>
        ) : null}
        <label className="field">
          <span className="label">{t("auth", "email")}</span>
          <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </label>
        <label className="field">
          <span className="label">{t("auth", "password")}</span>
          <input
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={signingUp ? "new-password" : "current-password"}
          />
          {signingUp ? <span className="hint">{t("auth", "passwordHint")}</span> : null}
        </label>
        {error ? <ErrorNote>{error}</ErrorNote> : null}
        <Button full type="submit" busy={busy} disabled={!canSubmit} label={t("auth", signingUp ? "signUpSubmit" : "submit")} />
        {signingUp ? null : <Button variant="link" className="self-start" label={t("auth", "forgot")} to="/forgot-password" />}
      </form>
      {GOOGLE_CLIENT_ID ? (
        <>
          <div className="or">{t("auth", "or")}</div>
          {/* Google signs in and signs up alike: the server creates the
              account on first use, or links the one with the same email. */}
          <GoogleButton
            signUp={signingUp}
            locale={locale}
            disabled={busy}
            onCredential={(idToken) => run(() => api.signInWithGoogle({ idToken }, { locale }))}
            onError={() => setError(t("auth", "failed"))}
          />
        </>
      ) : null}
      <p className="row t-label muted">
        {t("auth", signingUp ? "haveAccount" : "noAccount")}
        <button
          type="button"
          className="linkish"
          onClick={() => {
            setSigningUp(!signingUp);
            setError(null);
          }}
        >
          {t("auth", signingUp ? "signInLink" : "createAccount")}
        </button>
      </p>
      <div className="stack-sm">
        {signingUp ? <p className="t-label muted">{t("auth", "agree")}</p> : null}
        <LegalLinks />
      </div>
    </AuthFrame>
  );
}
