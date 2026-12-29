/* HTTP adapter — the real-backend implementation.
 *
 * The server resolves copy from `Accept-Language`, so screens receive plain,
 * already-translated strings.
 *
 * Every request carries the session's bearer token. A 401 clears the session,
 * which the auth guard turns into a redirect to sign-in. */

import { clearToken, getToken } from "@/lib/auth/session";
import type { NexlyApi, RequestOptions } from "./types";

export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? "";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly path: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(
  path: string,
  { locale }: RequestOptions,
  init?: RequestInit & { query?: Record<string, string | number | undefined> },
): Promise<T> {
  if (!API_BASE_URL) {
    throw new ApiError(0, path, "EXPO_PUBLIC_API_URL is not set. Copy .env.example to .env and point it at the backend.");
  }

  const url = new URL(path, API_BASE_URL);
  for (const [k, v] of Object.entries(init?.query ?? {})) {
    if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
  }

  const token = getToken();
  const res = await fetch(url, {
    ...init,
    headers: {
      "Accept-Language": locale,
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init?.headers,
    },
  });

  if (!res.ok) {
    // An expired or revoked token: drop it so the guard sends the user to
    // sign-in. Auth routes return 401 for bad credentials, which must NOT
    // sign out a session that does not exist yet -- clearToken is a no-op then.
    if (res.status === 401) await clearToken();

    // FastAPI puts a human-readable reason in `detail`. Surface it, since
    // screens show the error message for 4xx responses.
    let detail = `${res.status} ${res.statusText}`;
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") detail = body.detail;
    } catch {
      // Non-JSON error body; keep the status line.
    }
    throw new ApiError(res.status, path, detail);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

// `o` is optional because most mutations return locale-free data ({ ref },
// { xp }, ...). Pass it when the response contains user-facing copy.
const post = <T>(path: string, body: unknown, o: RequestOptions = { locale: "fr" }): Promise<T> =>
  request<T>(path, o, { method: "POST", body: JSON.stringify(body) });

const send = <T>(
  method: "PUT" | "PATCH" | "DELETE",
  path: string,
  body: unknown,
  o: RequestOptions = { locale: "fr" },
): Promise<T> =>
  request<T>(path, o, { method, body: body === undefined ? undefined : JSON.stringify(body) });

export const httpAdapter: NexlyApi = {
  register: (input, o) => post("/v1/auth/register", input, o),
  deleteAccount: () => send("DELETE", "/v1/me", undefined),
  login: (input, o) => post("/v1/auth/login", input, o),
  forgotPassword: (input) => post("/v1/auth/forgot", input),
  resetPassword: (input) => post("/v1/auth/reset", input),
  changePassword: (input) => post("/v1/auth/password", input),
  signInWithGoogle: (input, o) => post("/v1/auth/google", input, o),
  signInWithApple: (input, o) => post("/v1/auth/apple", input, o),

  getSettings: (o) => request("/v1/me/settings", o),
  updateSettings: (input, o) => send("PATCH", "/v1/me/settings", input, o),

  setAvatar: (input) => send("PUT", "/v1/me/avatar", input),
  removeAvatar: () => send("DELETE", "/v1/me/avatar", undefined),

  listNotifications: (o) => request("/v1/me/notifications", o),
  markNotificationsRead: () => post("/v1/me/notifications/read", {}),

  listBlocked: () => request("/v1/me/blocks", { locale: "fr" }),
  blockFromThread: (id) => post(`/v1/me/threads/${id}/block`, {}),
  unblock: (userId) => send("DELETE", `/v1/me/blocks/${userId}`, undefined),

  getOnboarding: (o) => request("/v1/onboarding", o),
  saveOnboarding: (input) => post("/v1/me/onboarding", input),

  listTeachers: (o) =>
    request("/v1/teachers", o, { query: { q: o.query, filter: o.filter } }),
  getTeacher: (id, o) => request(`/v1/teachers/${id}`, o),
  listReviews: (id, o) => request(`/v1/teachers/${id}/reviews`, o),
  listDiscoveryFilters: (o) => request("/v1/teachers/filters", o),

  getStudent: (o) => request("/v1/me/student", o),
  listCourses: (o) => request("/v1/me/courses", o),
  getCourse: (id, o) => request(`/v1/me/courses/${id}`, o),
  enrollInCourse: (id, o) => post(`/v1/me/courses/${id}/enroll`, {}, o),
  recordCourseProgress: (input, o) =>
    post(`/v1/me/courses/${input.courseId}/progress`, { completed: input.completed }, o),
  listGroupSessions: (o) => request("/v1/group-sessions", o),
  getGroupSession: (id, o) => request(`/v1/group-sessions/${id}`, o),
  joinGroupSession: (id) => post(`/v1/group-sessions/${id}/join`, {}),
  leaveGroupSession: (id) => post(`/v1/group-sessions/${id}/leave`, {}),
  listUpcomingLessons: (o) => request("/v1/me/lessons?status=upcoming", o),
  getLesson: (id, o) => request(`/v1/me/lessons/${id}`, o),
  listPastLessons: (o) => request("/v1/me/lessons?status=past", o),
  cancelLesson: (id) => post(`/v1/me/lessons/${id}/cancel`, {}),
  moveLesson: ({ lessonId, ...to }) => post(`/v1/me/lessons/${lessonId}/move`, to),
  listThreads: (o) => request("/v1/me/threads", o),
  openThread: (teacherId, o) => post("/v1/me/threads", { teacherId }, o),
  getThread: (id, o) => request(`/v1/me/threads/${id}`, o),
  sendMessage: (threadId, text, o, attachment) =>
    post(
      `/v1/me/threads/${threadId}/messages`,
      {
        text,
        attachmentAssetId: attachment?.assetId,
        attachmentName: attachment?.name,
      },
      o,
    ),

  listFavorites: () => request("/v1/me/favorites", { locale: "fr" }),
  saveFavorite: (id) => send("PUT", `/v1/me/favorites/${id}`, undefined),
  removeFavorite: (id) => send("DELETE", `/v1/me/favorites/${id}`, undefined),

  getAvailability: (id, o) => request(`/v1/teachers/${id}/availability`, o),
  listLessonTypes: (o) => request("/v1/lesson-types", o),
  createBooking: (input) => post("/v1/bookings", input),

  getTeacherProfile: (o) => request("/v1/me/teacher", o),
  getNextSession: (o) => request("/v1/me/teacher/next-session", o),
  getTeacherEdit: (o) => request("/v1/me/teacher/profile", o),
  updateTeacherEdit: (input, o) => send("PATCH", "/v1/me/teacher/profile", input, o),
  getWeek: (start, o) => request("/v1/me/teacher/week", o, { query: { start } }),
  listRequests: (o) => request("/v1/me/teacher/requests", o),
  listOwnGroups: (o) => request("/v1/me/teacher/groups", o),
  createGroup: (input, o) => post("/v1/me/teacher/groups", input, o),
  cancelGroup: (id) => post(`/v1/me/teacher/groups/${id}/cancel`, {}),
  listSlots: (date, o) => request("/v1/me/teacher/slots", o, { query: { day: date } }),
  addSlots: (input, o) => post("/v1/me/teacher/slots", input, o),
  deleteSlot: (id, o) => send("DELETE", `/v1/me/teacher/slots/${id}`, undefined, o),
  blockSlot: (id, o) => post(`/v1/me/teacher/slots/${id}/block`, {}, o),
  updateTeacherSettings: (input) => send("PATCH", "/v1/me/teacher/settings", input),
  acceptLesson: (id, o) => post(`/v1/me/teacher/lessons/${id}/accept`, {}, o),
  declineLesson: (id, o) => post(`/v1/me/teacher/lessons/${id}/decline`, {}, o),
  teacherCancelLesson: (id, o) => post(`/v1/me/teacher/lessons/${id}/cancel`, {}, o),
  addLessonMaterial: (input, o) =>
    post(
      `/v1/me/teacher/lessons/${input.lessonId}/materials`,
      { assetId: input.assetId, label: input.label },
      o,
    ),
  getTeacherContent: (o) => request("/v1/me/teacher/content", o),
  attachCourseLessonVideo: (input, o) =>
    send("PUT", `/v1/me/teacher/content/course-lessons/${input.lessonId}/video`, { assetId: input.assetId }, o),
  attachQuestionAudio: (input, o) =>
    send(
      "PUT",
      `/v1/me/teacher/content/quizzes/${input.quizId}/questions/${input.questionId}/audio`,
      { assetId: input.assetId },
      o,
    ),
  createCourse: (input, o) => post("/v1/me/teacher/content/courses", input, o),
  updateCourse: ({ courseId, patch }, o) =>
    send("PATCH", `/v1/me/teacher/content/courses/${courseId}`, patch, o),
  deleteCourse: (courseId, o) => send("DELETE", `/v1/me/teacher/content/courses/${courseId}`, undefined, o),
  addCourseLesson: ({ courseId, ...lesson }, o) =>
    post(`/v1/me/teacher/content/courses/${courseId}/lessons`, lesson, o),
  updateCourseLesson: ({ lessonId, patch }, o) =>
    send("PATCH", `/v1/me/teacher/content/course-lessons/${lessonId}`, patch, o),
  deleteCourseLesson: (lessonId, o) =>
    send("DELETE", `/v1/me/teacher/content/course-lessons/${lessonId}`, undefined, o),
  createQuiz: ({ courseId, title }, o) =>
    post(`/v1/me/teacher/content/courses/${courseId}/quiz`, { title }, o),
  deleteQuiz: (quizId, o) => send("DELETE", `/v1/me/teacher/content/quizzes/${quizId}`, undefined, o),
  addQuizQuestion: ({ quizId, question }, o) =>
    post(`/v1/me/teacher/content/quizzes/${quizId}/questions`, question, o),
  deleteQuizQuestion: ({ quizId, questionId }, o) =>
    send("DELETE", `/v1/me/teacher/content/quizzes/${quizId}/questions/${questionId}`, undefined, o),
  getStatementLink: (month) => post(`/v1/me/teacher/statement?month=${encodeURIComponent(month)}`, {}),
  listStatements: (o) => request("/v1/me/teacher/statements", o),
  listMovements: (o) => request("/v1/me/teacher/movements", o),
  addPayoutAccount: (input) => post("/v1/me/teacher/payout-accounts", input),
  removePayoutAccount: (id) => send("DELETE", `/v1/me/teacher/payout-accounts/${id}`, undefined),
  setDefaultPayoutAccount: (id) => post(`/v1/me/teacher/payout-accounts/${id}/default`, {}),
  unblockSlot: (id, o) => post(`/v1/me/teacher/slots/${id}/unblock`, {}, o),
  listLearners: (o) =>
    request("/v1/me/teacher/learners", o, { query: { status: o.status, q: o.query } }),
  getLearner: (id, o) => request(`/v1/me/teacher/learners/${id}`, o),
  saveLearnerNote: (input, o) =>
    send("PUT", `/v1/me/teacher/learners/${input.learnerId}/note`, {
      body: input.body,
      kind: input.kind,
    }, o),
  listRosterFilters: (o) => request("/v1/me/teacher/learners/filters", o),
  listTeacherResources: (o) => request("/v1/me/teacher/resources", o),
  listTeacherMaterials: (o) => request("/v1/me/teacher/materials", o),
  getEarnings: (o) => request("/v1/me/teacher/earnings", o),
  requestPayout: (input) => post("/v1/me/teacher/payouts", input),

  getApplication: (o) => request("/v1/me/application", o),
  saveApplication: (input, o) => send("PATCH", "/v1/me/application", input, o),
  submitApplication: () => post("/v1/me/application/submit", {}),
  attachApplicationVideo: (input, o) => post("/v1/me/application/video", input, o),

  requestUpload: (input) => post("/v1/media/uploads", input),
  completeUpload: (assetId) => post(`/v1/media/${assetId}/complete`, {}),
  getPlayback: (assetId) => request(`/v1/media/${assetId}`, { locale: "fr" }),

  registerDevice: (input) => post("/v1/me/devices", input),
  unregisterDevice: (token) => send("DELETE", `/v1/me/devices/${encodeURIComponent(token)}`, undefined),

  getClassroomSession: (id, o) => request(`/v1/sessions/${id}/classroom`, o),
  joinClassroom: (id, o) => post(`/v1/sessions/${id}/join`, {}, o),
  addClassroomNote: (input, o) =>
    post(`/v1/sessions/${input.sessionId}/notes`, { text: input.text }, o),
  getSessionSummary: (id, o) => request(`/v1/sessions/${id}/summary`, o),
  submitReview: (input) => post(`/v1/sessions/${input.sessionId}/review`, input),

  getQuiz: (id, o) => request(`/v1/quizzes/${id}`, o),
  submitQuizResult: (input) => post(`/v1/quizzes/${input.quizId}/results`, input),

  getReportContext: ({ kind, id }, o) =>
    kind === "thread"
      ? request(`/v1/me/threads/${id}/report-context`, o)
      : request(`/v1/sessions/${id}/report-context`, o),
  submitReport: ({ source: { kind, id }, ...report }) =>
    kind === "thread"
      ? post(`/v1/me/threads/${id}/reports`, report)
      : post(`/v1/sessions/${id}/reports`, report),
};
