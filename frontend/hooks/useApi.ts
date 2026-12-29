/* Data-fetching hook.
 *
 * Deliberately small — no cache, no dedupe. When the app gets a real backend,
 * swap the body for TanStack Query and keep the call sites identical. The locale
 * is part of the dependency list, so flipping FR/EN refetches automatically. */

import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { api } from "@/lib/api";
import type { Locale, RequestOptions } from "@/lib/api/types";
import { useI18n } from "@/lib/i18n";

export type QueryState<T> = {
  data: T | undefined;
  loading: boolean;
  error: Error | undefined;
  refetch: () => void;
};

/**
 * `useQuery(({ locale }) => api.listTeachers({ locale }), [])`
 *
 * `deps` are the values besides locale that should trigger a refetch.
 */
export function useQuery<T>(
  fetcher: (options: RequestOptions) => Promise<T>,
  deps: readonly unknown[] = [],
  /** Keep showing the last result while new deps load (search, filters). */
  { keep = false }: { keep?: boolean } = {},
): QueryState<T> {
  const { locale } = useI18n();
  // The result remembers which deps it answers, so a screen never shows one
  // record's data under another's address, not even for a frame.
  const [result, setResult] = useState<{ data: T; deps: readonly unknown[] } | undefined>(undefined);
  const [pending, setPending] = useState(true);
  const [failure, setFailure] = useState<{ error: Error; deps: readonly unknown[] } | undefined>(undefined);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setPending(true);
    setFailure(undefined);
    fetcher({ locale })
      .then((data) => {
        if (!cancelled) setResult({ data, deps });
      })
      .catch((e: unknown) => {
        if (!cancelled) setFailure({ error: e instanceof Error ? e : new Error(String(e)), deps });
      })
      .finally(() => {
        if (!cancelled) setPending(false);
      });
    return () => {
      cancelled = true;
    };
    // `fetcher` is an inline closure at every call site; `deps` is the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale, nonce, ...deps]);

  const refetch = useCallback(() => setNonce((n) => n + 1), []);
  // Coming back to a screen shows what changed while it was covered.
  const seen = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (seen.current) refetch();
      seen.current = true;
    }, [refetch]),
  );
  const error = failure && sameDeps(failure.deps, deps) ? failure.error : undefined;
  // A failed refetch keeps what is on screen; new deps start clean.
  const current = result !== undefined && (sameDeps(result.deps, deps) || (keep && !error));
  const data = current ? result.data : undefined;
  return { data, loading: pending || (!current && !error), error, refetch };
}

function sameDeps(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
}

/** For writes: exposes a pending flag and surfaces failures to the caller. */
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

/** Re-exported so screens that only need the raw client don't reach past this. */
export { api };
export type { Locale };
