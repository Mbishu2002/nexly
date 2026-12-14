/* The signed-in session: one bearer token in localStorage.
 *
 * Same contract as frontend/lib/auth/session.ts, which the shared HTTP client
 * imports (the Vite alias points it here). The same account as the app: a
 * Pass bought here is spent there. */

const TOKEN_KEY = "nexly.token";
const ONBOARDED_KEY = "nexly.onboarded";

const listeners = new Set<(token: string | null) => void>();

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function getToken(): string | null {
  return read(TOKEN_KEY);
}

export async function setToken(next: string): Promise<void> {
  localStorage.setItem(TOKEN_KEY, next);
  listeners.forEach((fn) => fn(next));
}

export async function clearToken(): Promise<void> {
  if (getToken() === null) return;
  localStorage.removeItem(TOKEN_KEY);
  listeners.forEach((fn) => fn(null));
}

export function subscribe(fn: (token: string | null) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/* Another tab signing in or out. */
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === TOKEN_KEY) listeners.forEach((fn) => fn(e.newValue));
  });
}

/* Whether this browser has been through language onboarding. */
export function hasOnboarded(): boolean {
  return read(ONBOARDED_KEY) === "1";
}

export function markOnboarded(): void {
  try {
    localStorage.setItem(ONBOARDED_KEY, "1");
  } catch {
    // Private mode: onboarding shows again next visit, which is harmless.
  }
}
