/* Where a signed-in person starts, and which space they were last in. */

import { api } from "./api";
import { hasOnboarded, markOnboarded } from "./session";

export type Area = "learner" | "teacher";

const KEY = "nexly.space";

export function lastSpace(): Area | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === "teacher" || v === "learner" ? v : null;
  } catch {
    return null;
  }
}

export function rememberSpace(area: Area | null): void {
  try {
    if (area) localStorage.setItem(KEY, area);
    else localStorage.removeItem(KEY);
  } catch {
    // Private mode: the default space opens next time.
  }
}

/** Teachers start in their schedule unless they last used the learner space.
 *  Someone who has already chosen languages is not asked again. */
export async function homePath(): Promise<string> {
  try {
    const me = await api.getStudent({ locale: "fr" });
    if (me.isTeacher && lastSpace() !== "learner") return "/schedule";
    if (me.isTeacher || me.languages.length) markOnboarded();
  } catch {
    // Offline or a server hiccup: the page itself will say so.
  }
  return hasOnboarded() ? "/discover" : "/onboarding";
}
