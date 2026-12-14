import { useEffect, useState } from "react";
import { GOOGLE_CLIENT_ID, GoogleButton } from "../components/GoogleButton";
import { Button, ErrorNote, LocaleToggle } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useI18n } from "../lib/i18n";
import { navigate } from "../lib/router";
import type { ScreenProps } from "../lib/screen";
import { hasOnboarded } from "../lib/session";
import { useWebT } from "../lib/webStrings";

/* Sign in, or create an account with email and password -- the same account
 * as the app. `?next=` brings the visitor back to where they were going. */
export default function SignIn({ query }: ScreenProps) {
  const { t, locale } = useI18n();
  const w = useWebT();
  const { signIn, status } = useAuth();
  const next = safeNext(query.get("next"));

  const [mode, setMode] = useState<"signIn" | "signUp">("signIn");
  const signingUp = mode === "signUp";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Signed in (here or in another tab): go on.
  useEffect(() => {
    if (status === "signedIn") navigate(next ?? (hasOnboarded() ? "/discover" : "/onboarding"), { replace: true });
  }, [status, next]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const token = signingUp
        ? await api.register({ name: name.trim(), email: email.trim(), password }, { locale })
        : await api.login({ email: email.trim(), password }, { locale });
      await signIn(token.access_token);
    } catch (err) {
      const s = err instanceof ApiError ? err.status : 0;
      setError(
        s === 409 ? t("auth", "emailTaken")
          : s === 422 ? t("auth", "passwordHint")
          : s === 401 || s === 403 ? t("auth", "invalid")
          : t("auth", "failed"),
      );
    } finally {
      setBusy(false);
    }
  };

  // Google signs in and signs up alike: the backend creates the account on
  // first use, or links it to an existing one with the same verified email.
  const google = async (idToken: string) => {
    setBusy(true);
    setError(null);
    try {
      const token = await api.signInWithGoogle({ idToken }, { locale });
      await signIn(token.access_token);
    } catch (err) {
      const s = err instanceof ApiError ? err.status : 0;
      setError(s === 409 ? t("auth", "emailTaken") : t("auth", "failed"));
    } finally {
      setBusy(false);
    }
  };

  const canSubmit =
    email.includes("@") && !busy && (signingUp ? name.trim().length > 0 && password.length >= 8 : password.length > 0);

  return (
    <div className="auth">
      <aside className="auth-art" aria-hidden="true">
        <img src="/mark.png" alt="" width={72} />
        <p className="t-display">{w("authArtTitle")}</p>
        <p className="t-body" style={{ color: "var(--primary-fixed)" }}>{w("authArtLead")}</p>
      </aside>
      <div className="auth-panel">
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <LocaleToggle />
        </div>
        <form className="auth-form" onSubmit={submit} noValidate>
          <div className="auth-brand">
            <img src="/mark.png" alt="Nexly" width={33} height={28} />
            <h1 className="t-display">{signingUp ? t("auth", "signUpTitle") : t("auth", "title")}</h1>
            <p className="t-body muted">{signingUp ? t("auth", "signUpLead") : t("auth", "lead")}</p>
          </div>
          <div className="stack">
            {signingUp ? (
              <label className="field">
                <span className="sr">{t("auth", "name")}</span>
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("auth", "name")} autoComplete="name" maxLength={160} />
              </label>
            ) : null}
            <label className="field">
              <span className="sr">{t("auth", "email")}</span>
              <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("auth", "email")} autoComplete="email" />
            </label>
            <label className="field">
              <span className="sr">{t("auth", "password")}</span>
              <input
                className="input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={signingUp ? `${t("auth", "password")} (${t("auth", "passwordHint")})` : t("auth", "password")}
                autoComplete={signingUp ? "new-password" : "current-password"}
              />
            </label>
            {error ? <ErrorNote>{error}</ErrorNote> : null}
            <Button full type="submit" busy={busy} disabled={!canSubmit} label={signingUp ? t("auth", "signUpSubmit") : t("auth", "submit")} />
          </div>
          {GOOGLE_CLIENT_ID ? (
            <>
              <div className="or">{t("auth", "or")}</div>
              <GoogleButton
                signUp={signingUp}
                locale={locale}
                disabled={busy}
                onCredential={google}
                onError={() => setError(t("auth", "failed"))}
              />
            </>
          ) : null}
          <p className="row t-caption muted" style={{ justifyContent: "center" }}>
            {signingUp ? t("auth", "haveAccount") : t("auth", "noAccount")}
            <button
              type="button"
              className="linkish"
              onClick={() => {
                setMode(signingUp ? "signIn" : "signUp");
                setError(null);
              }}
            >
              {signingUp ? t("auth", "signInLink") : t("auth", "createAccount")}
            </button>
          </p>
        </form>
      </div>
    </div>
  );
}

/** Only same-site paths, so a crafted link cannot bounce to another site. */
function safeNext(raw: string | null): string | null {
  return raw && raw.startsWith("/") && !raw.startsWith("//") && !raw.startsWith("/sign-in") ? raw : null;
}
