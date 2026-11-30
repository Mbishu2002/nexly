import { ApiError } from "./api";
import type { Strings } from "./i18n";

/** A message for the visitor, in their language, for any failed call. */
export function errorKey(e: unknown): keyof Strings {
  if (e instanceof ApiError) {
    if (e.status === 0) return "network";
    if (e.status === 429) return "tooMany";
  }
  return "generic";
}
