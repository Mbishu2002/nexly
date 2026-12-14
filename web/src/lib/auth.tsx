/* Who is signed in, as a status the router guards on. A 401 from the API
 * clears the token (shared HTTP client), which lands here as signed out. */

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { clearToken, getToken, setToken, subscribe } from "./session";

type Status = "signedOut" | "signedIn";

type Ctx = {
  status: Status;
  signIn: (accessToken: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>(() => (getToken() ? "signedIn" : "signedOut"));

  useEffect(() => subscribe((t) => setStatus(t ? "signedIn" : "signedOut")), []);

  const signIn = useCallback((t: string) => setToken(t), []);
  const signOut = useCallback(() => clearToken(), []);
  const value = useMemo(() => ({ status, signIn, signOut }), [status, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): Ctx {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
