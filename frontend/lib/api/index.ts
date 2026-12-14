/* The single seam between the app and its data.
 *
 * Screens import `api` from here and nothing else. All data comes from the
 * backend at EXPO_PUBLIC_API_URL; demo content lives in the backend dev seed
 * (`python -m app.db.seed`), not in the app. */

import { httpAdapter } from "./httpAdapter";
import type { NexlyApi } from "./types";

export const api: NexlyApi = httpAdapter;

export { ApiError, API_BASE_URL } from "./httpAdapter";
export * from "./types";
