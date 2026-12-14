import { useState } from "react";
import { useStore } from "../store";

export function SignIn() {
  const { signIn } = useStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <main className="signin">
      <div className="ndop" aria-hidden="true" />
      <form
        className="card signin-card"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            await signIn(email.trim(), password);
          } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
            setBusy(false);
          }
        }}
      >
        <span className="brand brand-dark">
          <img src="/mark.png" alt="" width="34" height="34" />
          <span className="wordmark"><span className="n">N</span>exly</span>
          <span className="brand-tag">Admin</span>
        </span>
        <h1>Sign in</h1>
        <p className="muted">For the Nexly team. Use an account with admin access.</p>
        <label className="field">
          <span className="label">Email</span>
          <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">
          <span className="label">Password</span>
          <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </main>
  );
}
