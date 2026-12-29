/* The web-only Pass endpoints (prices and Mobile Money checkout). They are
 * not in the shared NexlyApi because the app never shows prices. */

import { API_BASE_URL, ApiError } from "../lib/api";
import { clearToken, getToken } from "../lib/session";
import type { Locale } from "@shared/api/types";

import { safeNext } from "../lib/next";

export { safeNext };

export type Package = { id: string; credits: number; amountXaf: number };
export type Checkout = { paymentId: string; paymentUrl: string; status: string };
export type PaymentState = "created" | "pending" | "successful" | "failed" | "expired";
export type PaymentStatus = {
  paymentId: string;
  status: PaymentState | string;
  credits: number;
  amountXaf: number;
  passCredits: number;
};

/** One purchase; `date` is ISO. */
export type PaymentRow = { id: string; date: string; credits: number; amountXaf: number; status: PaymentState };

async function request<T>(path: string, locale: Locale, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(new URL(path, API_BASE_URL), {
      ...init,
      headers: {
        "Accept-Language": locale,
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
  } catch {
    throw new ApiError(0, path, "network");
  }
  if (!res.ok) {
    if (res.status === 401) await clearToken();
    let detail = res.statusText;
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") detail = body.detail;
    } catch {
      // Not JSON; keep the status text.
    }
    throw new ApiError(res.status, path, detail);
  }
  return (await res.json()) as T;
}

export const passApi = {
  packages: (locale: Locale) => request<Package[]>("/v1/web/packages", locale),
  checkout: (input: { packageId: string; phone: string }, locale: Locale) =>
    request<Checkout>("/v1/web/checkout", locale, { method: "POST", body: JSON.stringify(input) }),
  paymentStatus: (paymentId: string, locale: Locale) =>
    request<PaymentStatus>(`/v1/web/payments/${encodeURIComponent(paymentId)}`, locale),
  payments: (locale: Locale) => request<PaymentRow[]>("/v1/web/payments", locale),
  /** A short-lived link to the PDF. */
  receipt: (paymentId: string, locale: Locale) =>
    request<{ url: string }>(`/v1/web/payments/${encodeURIComponent(paymentId)}/receipt`, locale, { method: "POST" }),
};

/* Where to go once a payment is through. The payer comes back from Fapshi on
 * an address that only names the payment, so it is kept here, by payment. */
const nextKey = (paymentId: string) => `nexly.next.${paymentId}`;

export function rememberNext(paymentId: string, next: string | null): void {
  try {
    if (next) localStorage.setItem(nextKey(paymentId), next);
  } catch {
    // Storage is off: they land on Discover instead.
  }
}

export function nextFor(paymentId: string): string | null {
  try {
    return safeNext(localStorage.getItem(nextKey(paymentId)));
  } catch {
    return null;
  }
}

/** Fapshi wants 9 digits starting with 6; people type +237, spaces, dots. */
export function normalizePhone(raw: string): string | null {
  let digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("237")) digits = digits.slice(3);
  return /^6\d{8}$/.test(digits) ? digits : null;
}
