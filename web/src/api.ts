/* The API client. The only module that talks to the backend.
 *
 * Wire types mirror backend/app/schemas.py (RegisterIn, LoginIn, TokenOut,
 * Student, PackageOut, CheckoutIn/Out, PaymentStatusOut). */

import { clearToken, getToken } from "./session";

const BASE = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, init: RequestInit = {}, locale = "fr"): Promise<T> {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(new URL(path, BASE), {
      ...init,
      headers: {
        "Accept-Language": locale,
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init.headers,
      },
    });
  } catch {
    throw new ApiError(0, "network");
  }
  if (!res.ok) {
    // An expired session on an authenticated call: forget it. Login answers
    // 401 for a wrong password too, which must not sign anyone out -- there
    // is no token then, so clearing is harmless.
    if (res.status === 401) clearToken();
    let detail = res.statusText;
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") detail = body.detail;
    } catch {
      // Not JSON; keep the status text.
    }
    throw new ApiError(res.status, detail);
  }
  return (await res.json()) as T;
}

const post = <T>(path: string, body: unknown) =>
  request<T>(path, { method: "POST", body: JSON.stringify(body) });

export type Me = { name: string; passCredits: number };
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

type Token = { access_token: string };

export const api = {
  register: (input: { name: string; email: string; password: string }, locale: string) =>
    request<Token>("/v1/auth/register", { method: "POST", body: JSON.stringify(input) }, locale),
  login: (input: { email: string; password: string }) => post<Token>("/v1/auth/login", input),
  me: () => request<Me>("/v1/auth/me"),
  packages: () => request<Package[]>("/v1/web/packages"),
  checkout: (input: { packageId: string; phone: string }) => post<Checkout>("/v1/web/checkout", input),
  paymentStatus: (paymentId: string) =>
    request<PaymentStatus>(`/v1/web/payments/${encodeURIComponent(paymentId)}`),
};
