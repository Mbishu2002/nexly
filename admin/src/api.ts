/* The /v1/admin API (backend/app/api/v1/routes/admin.py). */

import type {
  AdminUser,
  Application,
  AuditEntry,
  Payment,
  Payout,
  QueueItem,
} from "./types";

export const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, "") ?? "";
const TOKEN_KEY = "nexly-admin-token";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const token = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const t = token.get();
  if (t) headers.Authorization = `Bearer ${t}`;
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your connection.");
  }
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const data = await res.json();
      detail = typeof data.detail === "string" ? data.detail : Array.isArray(data.detail) ? data.detail[0]?.msg ?? detail : detail;
    } catch {
      /* not JSON */
    }
    throw new ApiError(res.status, detail || `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

export interface Snapshot {
  users: AdminUser[];
  queue: QueueItem[];
  applications: Application[];
  payouts: Payout[];
  payments: Payment[];
  audit: AuditEntry[];
}

export const api = {
  async login(email: string, password: string) {
    const out = await call<{ access_token: string }>("POST", "/v1/auth/login", { email, password });
    token.set(out.access_token);
  },
  me: () => call<{ id: string; name: string; email: string }>("GET", "/v1/admin/me"),

  async snapshot(): Promise<Snapshot> {
    const [users, queue, applications, payouts, payments, audit] = await Promise.all([
      call<AdminUser[]>("GET", "/v1/admin/users"),
      call<QueueItem[]>("GET", "/v1/admin/queue"),
      call<Application[]>("GET", "/v1/admin/applications"),
      call<Payout[]>("GET", "/v1/admin/payouts"),
      call<Payment[]>("GET", "/v1/admin/payments"),
      call<AuditEntry[]>("GET", "/v1/admin/audit"),
    ]);
    return { users, queue, applications, payouts, payments, audit };
  },

  resolve: (id: string, outcome: "actioned" | "dismissed", note: string, suspendUser: boolean) =>
    call("POST", `/v1/admin/queue/${encodeURIComponent(id)}/resolve`, { outcome, note, suspendUser }),
  reopen: (id: string) => call("POST", `/v1/admin/queue/${encodeURIComponent(id)}/reopen`),
  suspend: (userId: string, suspended: boolean, note: string) =>
    call("POST", `/v1/admin/users/${encodeURIComponent(userId)}/suspension`, { suspended, note }),
  review: (id: string, approve: boolean, note: string, rateXaf?: number) =>
    call("POST", `/v1/admin/applications/${encodeURIComponent(id)}/review`, { approve, note, rateXaf }),
  sendPayout: (id: string) => call<{ detail: string }>("POST", `/v1/admin/payouts/${encodeURIComponent(id)}/send`),
  checkPayout: (id: string) => call<{ detail: string }>("POST", `/v1/admin/payouts/${encodeURIComponent(id)}/check`),
  runPayouts: () => call<{ detail: string }>("POST", "/v1/admin/payouts/run"),
  checkPayment: (id: string) => call<Payment>("POST", `/v1/admin/payments/${encodeURIComponent(id)}/check`),
};
