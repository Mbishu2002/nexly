import type { QueueItem } from "./types";

/** The response time the app promises reporters (catalog.REPORT_PROMISE). */
export const SLA_HOURS = 24;
const HOUR = 3_600_000;

export function formatXaf(n: number): string {
  return `${new Intl.NumberFormat("fr-FR").format(n).replace(/ | /g, " ")} FCFA`;
}

export function hoursSince(iso: string, now = Date.now()): number {
  return (now - Date.parse(iso)) / HOUR;
}

export function ago(iso: string, now = Date.now()): string {
  const h = hoursSince(iso, now);
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min ago`;
  if (h < 48) return `${Math.round(h)} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  });
}

export function initials(name: string): string {
  return name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
}

export type Sla = { tone: "ok" | "warn" | "bad"; label: string };

/** How an open item stands against the 24 h promise. */
export function sla(item: QueueItem, now = Date.now()): Sla {
  const left = SLA_HOURS - hoursSince(item.createdAt, now);
  if (left <= 0) return { tone: "bad", label: `Overdue by ${Math.max(1, Math.round(-left))} h` };
  if (left <= 8) return { tone: "warn", label: `${Math.max(1, Math.round(left))} h left` };
  return { tone: "ok", label: `${Math.round(left)} h left` };
}

/** A label for a wire value, or the value itself when it is new to us. */
export function label(map: Record<string, string>, key: string | null | undefined): string {
  return (key && map[key]) || (key ?? "").replace(/_/g, " ");
}

export const REASON: Record<string, string> = {
  harassment: "Harassment",
  inappropriate: "Inappropriate content",
  hate: "Hate speech",
  scam: "Scam or off-platform payment",
  noshow: "No-show",
};

export const CATEGORY: Record<string, string> = {
  off_platform_payment: "Off-platform payment",
  contact_exchange: "Contact details",
  harassment: "Harassment",
  sexual: "Sexual content",
};

export const SUBJECT: Record<string, string> = {
  message: "Message",
  media: "Video",
  profile: "Profile",
};

export const ACTION: Record<string, string> = {
  "queue.actioned": "Actioned a queue item",
  "queue.dismissed": "Dismissed a queue item",
  "queue.reopened": "Reopened a queue item",
  "user.suspended": "Suspended a user",
  "user.reinstated": "Reinstated a user",
  "application.approved": "Approved a teacher",
  "application.rejected": "Rejected a teacher",
  "payout.sent": "Sent a payout early",
  "payout.checked": "Checked a payout with Fapshi",
  "payout.batch_queued": "Started a payout run",
  "payment.checked": "Checked a payment with Fapshi",
};

export const DESTINATION: Record<string, string> = {
  mtn_momo: "MTN MoMo",
  orange_money: "Orange Money",
};

export const PACKAGE: Record<string, string> = {
  trial: "Trial lesson",
  pack5: "5 lessons",
  pack10: "10 lessons",
};

export function queueTitle(item: QueueItem): string {
  return item.kind === "report" ? label(REASON, item.reason) : label(CATEGORY, item.category);
}

/** The user an item is about. */
export function subjectUserId(item: QueueItem): string {
  return item.kind === "report" ? item.reportedUserId : item.userId;
}
