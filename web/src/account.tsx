/* Who is signed in, re-read whenever the token changes. */

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, type Me } from "./api";
import { clearToken, getToken, onTokenChange } from "./session";

type Account = { me: Me | null; loading: boolean; refresh: () => void; signOut: () => void };

const Ctx = createContext<Account | null>(null);

export function AccountProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(() => {
    if (!getToken()) {
      setMe(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    api
      .me()
      .then(setMe)
      .catch(() => setMe(null))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    refresh();
    return onTokenChange(refresh);
  }, [refresh]);

  return (
    <Ctx.Provider value={{ me, loading, refresh, signOut: clearToken }}>{children}</Ctx.Provider>
  );
}

export function useAccount(): Account {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAccount outside AccountProvider");
  return v;
}
