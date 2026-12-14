/* The app's data seam: the mobile app's HTTP client and wire types, shared
 * as-is (see vite.config.ts). Screens import `api` from here. */

import { httpAdapter } from "@shared/api/httpAdapter";
import type { NexlyApi } from "@shared/api/types";

export const api: NexlyApi = httpAdapter;
export { ApiError, API_BASE_URL } from "@shared/api/httpAdapter";
export type * from "@shared/api/types";
