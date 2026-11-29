/* The signed-in session: one bearer token, persisted across launches.
 *
 * Kept outside React so the HTTP adapter can read the token on every request
 * and clear it on a 401 without a hook. `AuthProvider` subscribes to changes
 * and turns them into navigation.
 *
 * Stored in AsyncStorage rather than the keychain: the token is a short-lived
 * JWT that grants no more than the app itself does, and AsyncStorage is
 * already a dependency. Move to expo-secure-store if refresh tokens are added. */

import AsyncStorage from "@react-native-async-storage/async-storage";

const TOKEN_KEY = "nexly.session.token";
const ONBOARDED_KEY = "nexly.session.onboarded";

let token: string | null = null;
let hydrated = false;
const listeners = new Set<(token: string | null) => void>();

function emit() {
  for (const fn of listeners) fn(token);
}

/** Reads the stored token once. Safe to call repeatedly. */
export async function hydrateSession(): Promise<string | null> {
  if (hydrated) return token;
  try {
    token = await AsyncStorage.getItem(TOKEN_KEY);
  } catch {
    token = null;
  }
  hydrated = true;
  return token;
}

export function getToken(): string | null {
  return token;
}

export async function setToken(next: string): Promise<void> {
  token = next;
  emit();
  await AsyncStorage.setItem(TOKEN_KEY, next).catch(() => {});
}

export async function clearToken(): Promise<void> {
  if (token === null) return;
  token = null;
  emit();
  await AsyncStorage.removeItem(TOKEN_KEY).catch(() => {});
}

export function subscribe(fn: (token: string | null) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/* Whether this device has been through language onboarding. Stored per device,
 * not per account: it only decides which screen opens after sign-in. */
export async function hasOnboarded(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(ONBOARDED_KEY)) === "1";
  } catch {
    return false;
  }
}

export async function markOnboarded(): Promise<void> {
  await AsyncStorage.setItem(ONBOARDED_KEY, "1").catch(() => {});
}
