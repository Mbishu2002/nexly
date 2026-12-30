import { useEffect, useState } from "react";
import { errorText } from "@shared/errors";
import { AuthFrame, LegalLine } from "../components/AuthFrame";
import { ProviderButtons } from "../components/ProviderButtons";
import { Button, ErrorNote } from "../components/ui";
import { api, ApiError, type AuthToken } from "../lib/api";
import { useAuth } from "../lib/auth";
import { homePath } from "../lib/home";
import { useI18n } from "../lib/i18n";
import { safeNext } from "../lib/next";
import { Link, navigate } from "../lib/router";
import type { ScreenProps } from "../lib/screen";

// Kept when switching between the two pages.
let typedEmail = "";

/* /sign-in and /sign-up: Google, Apple, or an email and password, for the same
 * account as the app. `?next=` brings the visitor back to where they were going. */
export default function SignIn({ query }: ScreenProps) {
  const { t, locale } = useI18n();
  const { signIn, status } = useAuth();
  const next = safeNext(query.get("next"));

  const signingUp = location.pathname === "/sign-up";
  const [name, setName] = useState("");
  const [email, setEmail] = useState(typedEmail);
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
    if (!canSubmit) return setError(t("auth", signingUp ? "needSignUp" : "needSignIn"));
    void run(() =>
      signingUp
        ? api.register({ name: name.trim(), email: email.trim(), password }, { locale })
        : api.login({ email: email.trim(), password }, { locale }),
    );
  };

  const canSubmit = email.includes("@") && (signingUp ? name.trim().length > 0 && password.length >= 8 : password.length > 0);

  return (
    <AuthFrame
      title={t("auth", signingUp ? "signUpTitle" : "title")}
      lead={
        <>
          {t("auth", signingUp ? "haveAccount" : "noAccount")}{" "}
          <Link className="auth-switch" to={`${signingUp ? "/sign-in" : "/sign-up"}${next ? `?next=${encodeURIComponent(next)}` : ""}`}>
            {t("auth", signingUp ? "signInLink" : "createAccount")}
          </Link>
        </>
      }
    >
      <ProviderButtons
        signUp={signingUp}
        disabled={busy}
        onGoogle={(idToken) => void run(() => api.signInWithGoogle({ idToken }, { locale }))}
        onApple={(idToken, appleName) => void run(() => api.signInWithApple({ idToken, name: appleName }, { locale }))}
        onError={setError}
      />
      <div className="or">{t("auth", "or")}</div>
      <form className="stack-form" onSubmit={submit} noValidate>
        {signingUp ? (
          <label className="field">
            <span className="label">{t("auth", "name")}</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={120} />
          </label>
        ) : null}
        <label className="field">
          <span className="label">{t("auth", "email")}</span>
          <input
            className="input"
            type="email"
            value={email}
            onChange={(e) => {
              typedEmail = e.target.value;
              setEmail(e.target.value);
            }}
            autoComplete="email"
          />
        </label>
        <div className="field">
          <span className="row between">
            <label className="label" htmlFor="password">
              {t("auth", "password")}
            </label>
            {signingUp ? <span className="hint">{t("auth", "passwordHint")}</span> : (
              <Link className="t-label auth-switch" to="/forgot-password">
                {t("auth", "forgot")}
              </Link>
            )}
          </span>
          <input
            id="password"
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={signingUp ? "new-password" : "current-password"}
          />
        </div>
        {error ? <ErrorNote>{error}</ErrorNote> : null}
        <Button full type="submit" busy={busy} label={t("auth", signingUp ? "signUpSubmit" : "submit")} />
      </form>
      <LegalLine />
    </AuthFrame>
  );
}
