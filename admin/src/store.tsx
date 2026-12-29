/* The admin's state, behind one interface with two sources:
 *
 * - live: VITE_API_URL is set. Sign in, load every list from /v1/admin, and
 *   after each action reload them. The server writes the audit trail.
 * - demo: no API. Dummy data (data.ts) in a reducer, saved to localStorage;
 *   every change writes an audit entry here instead.
 *
 * Pages only see `state` and `actions`, so they do not care which. */

import { createContext, useCallback, useContext, useEffect, useReducer, useState, type ReactNode } from "react";
import { api, API_URL, ApiError, token } from "./api";
import { buildState } from "./data";
import type { AdminState, AuditEntry } from "./types";

export const MODE: "live" | "demo" = API_URL ? "live" : "demo";
const KEY = "nexly-admin-demo-v3";

export interface Actions {
  resolve(id: string, outcome: "actioned" | "dismissed", note: string, suspendUserId?: string): Promise<void>;
  reopen(id: string): Promise<void>;
  suspend(userId: string, suspended: boolean, note: string): Promise<void>;
  review(id: string, approve: boolean, note: string, rateXaf?: number): Promise<void>;
  sendPayout(id: string): Promise<void>;
  checkPayout(id: string): Promise<void>;
  runPayouts(): Promise<void>;
  checkPayment(id: string): Promise<void>;
  reset(): void;
  signOut(): void;
}

export type Notice = { tone: "ok" | "bad"; text: string } | null;

// ------------------------------------------------------------------ demo

type Demo =
  | { type: "resolve"; id: string; outcome: "actioned" | "dismissed"; note: string; suspendUserId?: string }
  | { type: "reopen"; id: string }
  | { type: "suspend"; userId: string; suspended: boolean; note: string }
  | { type: "review"; id: string; approve: boolean; note: string }
  | { type: "sendPayout"; id: string }
  | { type: "checkPayout"; id: string }
  | { type: "runPayouts" }
  | { type: "checkPayment"; id: string }
  | { type: "load"; state: AdminState }
  | { type: "reset" };

function audit(state: AdminState, action: string, target: string, note: string): AuditEntry[] {
  return [
    { id: `a-${Date.now().toString(36)}-${state.audit.length}`, at: new Date().toISOString(), actor: state.me.name, action, target, note },
    ...state.audit,
  ];
}

function reducer(state: AdminState, a: Demo): AdminState {
  const now = new Date().toISOString();
  switch (a.type) {
    case "load":
      return a.state;
    case "reset":
      return buildState();
    case "resolve": {
      let next: AdminState = {
        ...state,
        queue: state.queue.map((q) =>
          q.id === a.id ? { ...q, status: a.outcome, resolvedAt: now, resolvedBy: state.me.name, note: a.note } : q,
        ),
        audit: audit(state, `queue.${a.outcome}`, a.id, a.note),
      };
      if (a.suspendUserId) next = reducer(next, { type: "suspend", userId: a.suspendUserId, suspended: true, note: a.note });
      return next;
    }
    case "reopen":
      return {
        ...state,
        queue: state.queue.map((q) =>
          q.id === a.id ? { ...q, status: "open", resolvedAt: undefined, resolvedBy: undefined, note: undefined } : q,
        ),
        audit: audit(state, "queue.reopened", a.id, ""),
      };
    case "suspend":
      return {
        ...state,
        users: state.users.map((u) =>
          u.id === a.userId ? { ...u, suspended: a.suspended, suspendedNote: a.suspended ? a.note : undefined } : u,
        ),
        audit: audit(state, a.suspended ? "user.suspended" : "user.reinstated", a.userId, a.note),
      };
    case "review": {
      const app = state.applications.find((x) => x.id === a.id);
      return {
        ...state,
        // An approved applicant becomes a teacher.
        users: state.users.map((u) => (a.approve && u.id === app?.userId ? { ...u, role: "teacher" } : u)),
        applications: state.applications.map((x) =>
          x.id === a.id
            ? { ...x, status: a.approve ? "approved" : "rejected", reviewedAt: now, reviewedBy: state.me.name, note: a.note }
            : x,
        ),
        audit: audit(state, a.approve ? "application.approved" : "application.rejected", a.id, a.note),
      };
    }
    case "sendPayout":
      return {
        ...state,
        payouts: state.payouts.map((p) =>
          p.id === a.id ? { ...p, status: "processing", sentAt: now, providerRef: `po-tx-${Date.now().toString(36)}` } : p,
        ),
        audit: audit(state, "payout.sent", a.id, ""),
      };
    case "checkPayout":
      return {
        ...state,
        payouts: state.payouts.map((p) => (p.id === a.id ? { ...p, status: "paid" } : p)),
        audit: audit(state, "payout.checked", a.id, "Fapshi: paid"),
      };
    case "runPayouts":
      return {
        ...state,
        payouts: state.payouts.map((p) =>
          p.status === "requested" ? { ...p, status: "processing", sentAt: now, providerRef: `po-tx-${p.id}` } : p,
        ),
        audit: audit(state, "payout.batch_queued", now.slice(0, 10), ""),
      };
    case "checkPayment":
      return {
        ...state,
        payments: state.payments.map((p) => (p.id === a.id ? { ...p, status: "successful", settledAt: now } : p)),
        audit: audit(state, "payment.checked", a.id, "Fapshi: successful"),
      };
  }
}

function loadDemo(): AdminState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as AdminState;
  } catch {
    /* fresh data below */
  }
  return buildState();
}

const EMPTY: AdminState = { me: { name: "", email: "" }, users: [], queue: [], applications: [], payouts: [], payments: [], audit: [] };

// ------------------------------------------------------------------ provider

type Phase = "loading" | "signedOut" | "ready";

interface Ctx {
  state: AdminState;
  actions: Actions;
  phase: Phase;
  notice: Notice;
  setNotice: (n: Notice) => void;
  signIn(email: string, password: string): Promise<void>;
}

const StoreCtx = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, () => (MODE === "demo" ? loadDemo() : EMPTY));
  const [phase, setPhase] = useState<Phase>(MODE === "demo" ? "ready" : token.get() ? "loading" : "signedOut");
  const [notice, setNotice] = useState<Notice>(null);

  useEffect(() => {
    if (MODE === "demo") localStorage.setItem(KEY, JSON.stringify(state));
  }, [state]);

  const reload = useCallback(async () => {
    const [me, snap] = await Promise.all([api.me(), api.snapshot()]);
    dispatch({ type: "load", state: { me: { name: me.name, email: me.email }, ...snap } });
    setPhase("ready");
  }, []);

  const signOut = useCallback(() => {
    token.clear();
    dispatch({ type: "load", state: EMPTY });
    setPhase("signedOut");
  }, []);

  useEffect(() => {
    if (MODE !== "live" || phase !== "loading") return;
    reload().catch((e) => {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) signOut();
      else setNotice({ tone: "bad", text: e.message });
    });
  }, [phase, reload, signOut]);

  // Live: call the API, then reload everything. Demo: the reducer.
  const run = useCallback(
    async (demo: Demo, live: () => Promise<unknown>, done: string) => {
      try {
        if (MODE === "demo") dispatch(demo);
        else {
          await live();
          await reload();
        }
        setNotice({ tone: "ok", text: done });
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) signOut();
        setNotice({ tone: "bad", text: e instanceof Error ? e.message : String(e) });
        throw e;
      }
    },
    [reload, signOut],
  );

  const actions: Actions = {
    resolve: (id, outcome, note, suspendUserId) =>
      run({ type: "resolve", id, outcome, note, suspendUserId }, () => api.resolve(id, outcome, note, !!suspendUserId),
        outcome === "actioned" ? (suspendUserId ? "Actioned, and the user is suspended." : "Actioned.") : "Dismissed."),
    reopen: (id) => run({ type: "reopen", id }, () => api.reopen(id), "Reopened."),
    suspend: (userId, suspended, note) =>
      run({ type: "suspend", userId, suspended, note }, () => api.suspend(userId, suspended, note), suspended ? "Suspended." : "Reinstated."),
    review: (id, approve, note, rateXaf) =>
      run({ type: "review", id, approve, note }, () => api.review(id, approve, note, rateXaf), approve ? "Approved: the teacher is live." : "Rejected."),
    sendPayout: (id) => run({ type: "sendPayout", id }, () => api.sendPayout(id), "Payout sent to Fapshi."),
    checkPayout: (id) => run({ type: "checkPayout", id }, () => api.checkPayout(id), "Status updated from Fapshi."),
    runPayouts: () => run({ type: "runPayouts" }, () => api.runPayouts(), "Payout run queued."),
    checkPayment: (id) => run({ type: "checkPayment", id }, () => api.checkPayment(id), "Status updated from Fapshi."),
    reset: () => dispatch({ type: "reset" }),
    signOut,
  };

  const signIn = async (email: string, password: string) => {
    await api.login(email, password);
    try {
      await reload();
    } catch (e) {
      token.clear();
      if (e instanceof ApiError && e.status === 403) throw new ApiError(403, "This account is not an admin.");
      throw e;
    }
  };

  // Notices clear themselves.
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), notice.tone === "ok" ? 3500 : 7000);
    return () => clearTimeout(t);
  }, [notice]);

  return (
    <StoreCtx.Provider value={{ state, actions, phase, notice, setNotice, signIn }}>{children}</StoreCtx.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreCtx);
  if (!ctx) throw new Error("useStore outside StoreProvider");
  return ctx;
}

export function useUser(id: string | undefined) {
  const { state } = useStore();
  return state.users.find((u) => u.id === id);
}
