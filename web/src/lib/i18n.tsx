/* Locale state + the `t` accessor, over the mobile app's dictionaries
 * (frontend/lib/i18n/strings.ts), so web and app copy never drift.
 *
 * Resolution: the stored choice, then the browser language, then French. The
 * locale is part of every query's dependencies, so flipping it re-translates
 * the chrome and refetches content in the other language. */

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { dictionaries, type Dictionary } from "@shared/i18n/strings";
import type { Locale } from "@shared/api/types";

const STORAGE_KEY = "nexly.locale";

type Section = keyof Dictionary;

type Ctx = {
  locale: Locale;
  setLocale: (l: Locale) => void;
  toggleLocale: () => void;
  isDeviceDefault: boolean;
  t: <S extends Section, K extends keyof Dictionary[S]>(section: S, key: K) => Dictionary[S][K];
  fill: (template: string, values: Record<string, string | number>) => string;
};

const LocaleContext = createContext<Ctx | null>(null);

function stored(): Locale | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === "fr" || v === "en" ? v : null;
  } catch {
    return null;
  }
}

function browserLocale(): Locale {
  for (const l of navigator.languages ?? [navigator.language]) {
    const code = l.slice(0, 2).toLowerCase();
    if (code === "fr" || code === "en") return code;
  }
  return "fr";
}

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => stored() ?? browserLocale());
  const [isDeviceDefault, setIsDeviceDefault] = useState(() => stored() === null);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    setIsDeviceDefault(false);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Not persisted; the choice still holds for this visit.
    }
  }, []);

  const t = useCallback(
    <S extends Section, K extends keyof Dictionary[S]>(section: S, key: K) =>
      dictionaries[locale][section][key],
    [locale],
  );

  const fill = useCallback(
    (template: string, values: Record<string, string | number>) =>
      template.replace(/\{(\w+)\}/g, (_, k) => String(values[k] ?? `{${k}}`)),
    [],
  );

  const value = useMemo<Ctx>(
    () => ({
      locale,
      setLocale,
      toggleLocale: () => setLocale(locale === "fr" ? "en" : "fr"),
      isDeviceDefault,
      t,
      fill,
    }),
    [locale, setLocale, isDeviceDefault, t, fill],
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useI18n(): Ctx {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error("useI18n must be used inside <LocaleProvider>");
  return ctx;
}

/** 30000 -> "30 000 FCFA" (fr) / "30,000 FCFA" (en). */
export function formatXaf(amount: number, locale: Locale): string {
  return `${new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-GB").format(amount)} FCFA`;
}

export function formatXafShort(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k` : `${n}`;
}
