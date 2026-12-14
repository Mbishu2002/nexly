/* Data fetching, as in the app (frontend/hooks/useApi.ts): no cache, the
 * locale is a dependency so flipping FR/EN refetches. */

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { RequestOptions } from "./api";
import { useI18n } from "./i18n";

export type QueryState<T> = {
  data: T | undefined;
  loading: boolean;
  error: Error | undefined;
  refetch: () => void;
};

export function useQuery<T>(
  fetcher: (options: RequestOptions) => Promise<T>,
  deps: readonly unknown[] = [],
): QueryState<T> {
  const { locale } = useI18n();
  const [data, setData] = useState<T | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | undefined>(undefined);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(undefined);
    fetcher({ locale })
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e : new Error(String(e)));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // `fetcher` is an inline closure at every call site; `deps` is the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale, nonce, ...deps]);

  const refetch = useCallback(() => setNonce((n) => n + 1), []);
  return { data, loading, error, refetch };
}

export function useMutation<TInput, TResult>(
  mutate: (input: TInput, options: RequestOptions) => Promise<TResult>,
) {
  const { locale } = useI18n();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<Error | undefined>(undefined);

  const run = useCallback(
    async (input: TInput): Promise<TResult | undefined> => {
      setPending(true);
      setError(undefined);
      try {
        return await mutate(input, { locale });
      } catch (e: unknown) {
        setError(e instanceof Error ? e : new Error(String(e)));
        return undefined;
      } finally {
        setPending(false);
      }
    },
    [mutate, locale],
  );

  return { run, pending, error };
}

/** Width (px) from which the layout switches to the top bar. */
export const WIDE = 900;
const wideQuery = typeof window !== "undefined" ? window.matchMedia(`(min-width: ${WIDE}px)`) : null;

/** True on large screens: navigation moves from the bottom bar to the
 *  avatar + menu button at the top right. */
export function useWide(): boolean {
  return useSyncExternalStore(
    (cb) => {
      wideQuery?.addEventListener("change", cb);
      return () => wideQuery?.removeEventListener("change", cb);
    },
    () => wideQuery?.matches ?? false,
  );
}
