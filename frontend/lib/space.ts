/* Where a signed-in person starts, and which space they were last in.
 * The website has the same rules in web/src/lib/home.ts. */

import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Href } from "expo-router";
import { api } from "@/lib/api";
import { hasOnboarded, markOnboarded } from "@/lib/auth/session";

export type Space = "learner" | "teacher";

const KEY = "nexly.space";
let current: Space | null = null;

/** The space in use, for screens both spaces share. */
export const lastSpace = (): Space => current ?? "learner";

export function rememberSpace(space: Space | null): void {
  current = space;
  (space ? AsyncStorage.setItem(KEY, space) : AsyncStorage.removeItem(KEY)).catch(() => {});
}

/** Teachers start in their schedule unless they last used the learner space.
 *  Someone who has already chosen languages is not asked again. Null: the
 *  language questions come first. */
export async function homePath(): Promise<Href | null> {
  const stored = await AsyncStorage.getItem(KEY).catch(() => null);
  try {
    const me = await api.getStudent({ locale: "fr" });
    if (me.isTeacher && stored !== "learner") return "/schedule";
    if (me.isTeacher || me.languages.length) await markOnboarded();
  } catch {
    // Offline or a server hiccup: the page itself will say so.
  }
  return (await hasOnboarded()) ? "/discover" : null;
}
