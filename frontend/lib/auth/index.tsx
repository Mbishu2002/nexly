/* Auth state for the app, and the route guard that enforces it.
 *
 * Signed-out users can only see the auth screen; everyone else is bounced
 * off it. The guard lives in one place (`useAuthGuard`, mounted by the root
 * layout) so no screen has to check for itself. */

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useRouter, useSegments } from "expo-router";
import { homePath, rememberSpace } from "@/lib/space";
import { registerForPush, unregisterForPush } from "@/lib/push";
import {
  clearToken,
  getToken,
  hydrateSession,
  setToken,
  subscribe,
} from "./session";

type Status = "loading" | "signedOut" | "signedIn";

type Ctx = {
  status: Status;
  /** Store a token from any of the sign-in methods. */
  signIn: (accessToken: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");

  useEffect(() => {
    let cancelled = false;
    hydrateSession().then((t) => {
      if (!cancelled) setStatus(t ? "signedIn" : "signedOut");
    });
    // A 401 from the HTTP adapter clears the token; this turns that into a
    // signed-out state, which the guard then routes to the sign-in screen.
    const unsubscribe = subscribe((t) => setStatus(t ? "signedIn" : "signedOut"));
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const signIn = useCallback((accessToken: string) => setToken(accessToken), []);
  const signOut = useCallback(async () => {
    // Needs the token still set, so it runs before the session is cleared.
    await unregisterForPush();
    rememberSpace(null);
    await clearToken();
  }, []);

  useEffect(() => {
    if (status === "signedIn") registerForPush();
  }, [status]);

  const value = useMemo(() => ({ status, signIn, signOut }), [status, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): Ctx {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

/** Keeps signed-out users on the sign-in screens and signed-in users off it. */
export function useAuthGuard() {
  const { status } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const onAuthScreen = segments[0] === "sign-in" || segments[0] === "forgot-password";

  useEffect(() => {
    if (status === "loading") return;

    if (status === "signedOut" && !onAuthScreen) {
      router.replace("/sign-in");
      return;
    }

    if (status === "signedIn" && onAuthScreen) {
      // First launch goes through language onboarding.
      homePath().then((to) => router.replace(to ?? "/"));
    }
  }, [status, onAuthScreen, router]);

  return status;
}

export { getToken };
