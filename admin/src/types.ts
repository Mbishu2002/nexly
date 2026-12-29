/* Shapes the admin works with. They follow the backend models
 * (backend/app/models.py) so the dummy data can later be swapped for an
 * /v1/admin API without touching the pages. */

export type Role = "learner" | "teacher" | "admin";
export type Resolution = "open" | "actioned" | "dismissed";

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  city: string;
  joinedAt: string; // ISO
  lessons: number;
  suspended: boolean;
  suspendedNote?: string;
}

/** A person's complaint about a lesson (models.Report). */
export interface Report {
  kind: "report";
  id: string;
  reporterId: string;
  reportedUserId: string;
  lessonRef: string; // NK-XXXXXXXX, what the app shows the reporter
  lessonTopic: string;
  reason: string; // harassment | inappropriate | hate | scam | noshow
  detail: string;
  status: Resolution;
  createdAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
  note?: string;
}

/** Something the classifier objected to (models.ModerationFlag). */
export interface Flag {
  kind: "flag";
  id: string;
  subjectType: string; // message | media | profile
  userId: string;
  category: string; // off_platform_payment | contact_exchange | harassment | sexual | ...
  score: number; // 0..1
  source: string; // heuristic | hosted
  excerpt: string;
  status: Resolution;
  createdAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
  note?: string;
}

export type QueueItem = Report | Flag;

export interface Application {
  id: string;
  userId: string;
  languages: string[];
  basins: string[];
  documents: { name: string; kind: "id" | "diploma" | "other" }[];
  introVideoSeconds: number | null;
  introVideoUrl?: string | null; // short-lived playback URL (live mode only)
  headline?: string;
  bio: string;
  city?: string;
  credential?: string;
  submittedAt: string;
  status: "pending" | "approved" | "rejected";
  reviewedAt?: string;
  reviewedBy?: string;
  note?: string;
}

export interface Payout {
  id: string;
  teacherId: string;
  amountXaf: number;
  destination: string; // mtn_momo | orange_money
  maskedNumber: string;
  status: "requested" | "processing" | "paid" | "failed";
  providerRef?: string; // Fapshi transfer id, once sent
  requestedAt: string;
  sentAt?: string;
  error?: string;
}

export interface Payment {
  id: string;
  userId: string;
  packageId: string; // trial | pack5 | pack10
  amountXaf: number;
  credits: number;
  status: "pending" | "successful" | "failed" | "expired";
  providerRef: string; // Fapshi transId
  payerPhone: string; // masked
  createdAt: string;
  settledAt?: string;
}

export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  action: string;
  target: string;
  note: string;
}

export interface AdminState {
  me: { name: string; email: string };
  users: AdminUser[];
  queue: QueueItem[];
  applications: Application[];
  payouts: Payout[];
  payments: Payment[];
  audit: AuditEntry[];
}
