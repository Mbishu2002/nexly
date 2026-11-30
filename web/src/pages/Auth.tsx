import { useState } from "react";
import { api, ApiError } from "../api";
import { errorKey } from "../errors";
import { useI18n, type Strings } from "../i18n";
import { navigate } from "../router";
import { setToken } from "../session";

/** Sign in or create an account, then go on to `next` (the checkout). */
export function Auth({ next }: { next: string }) {
  const { t, locale } = useI18n();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<keyof Strings | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const { access_token } =
        mode === "in"
          ? await api.login({ email: email.trim(), password })
          : await api.register({ name: name.trim(), email: email.trim(), password }, locale);
      setToken(access_token);
      // Only ever continue inside this site.
      navigate(next.startsWith("/") && !next.startsWith("//") ? next : "/", { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setError("badCredentials");
      else if (err instanceof ApiError && err.status === 409) setError("emailTaken");
      else setError(errorKey(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="wrap section narrow">
      <h1>{t(mode === "in" ? "authTitleIn" : "authTitleUp")}</h1>
      <p className="muted">{t("authLead")}</p>

      <form className="form" onSubmit={submit}>
        {mode === "up" ? (
          <label>
            {t("name")}
            <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={160}
                   autoComplete="name" />
          </label>
        ) : null}
        <label>
          {t("email")}
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required
                 autoComplete="email" />
        </label>
        <label>
          {t("password")}
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                 required minLength={mode === "up" ? 8 : undefined}
                 autoComplete={mode === "in" ? "current-password" : "new-password"} />
          {mode === "up" ? <span className="hint">{t("passwordHint")}</span> : null}
        </label>

        {error ? <p className="error" role="alert">{t(error)}</p> : null}

        <button className="btn btn-primary" disabled={busy}>
          {t(mode === "in" ? "submitIn" : "submitUp")}
        </button>
      </form>

      <button className="link" onClick={() => { setMode(mode === "in" ? "up" : "in"); setError(null); }}>
        {t(mode === "in" ? "toUp" : "toIn")}
      </button>
      <p className="hint">{t("oauthHint")}</p>
    </section>
  );
}
