/* Dummy data. Nothing here comes from or goes to the API: every action in
 * the admin edits this in memory and saves it to localStorage, so the demo
 * survives a reload and "Reset demo data" starts it over.
 *
 * Times are relative to when the data is built, so the 24 h response clock
 * on the queue always has something open, something close and something
 * overdue. */

import type {
  AdminState,
  AdminUser,
  Application,
  AuditEntry,
  Flag,
  Payment,
  Payout,
  QueueItem,
  Report,
} from "./types";

const HOUR = 3_600_000;
const ago = (hours: number, now: number) => new Date(now - hours * HOUR).toISOString();

/** Small seeded PRNG, so the generated history is the same on every reset. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const PEOPLE: [string, string, AdminUser["role"], string][] = [
  ["u-franck", "Franck Mbarga", "learner", "Douala"],
  ["u-henriette", "Henriette Ngo Bassa", "teacher", "Yaoundé"],
  ["u-estelle", "Estelle Ngo Biyong", "teacher", "Douala"],
  ["u-kevin", "Kevin Tabi", "teacher", "Buea"],
  ["u-brice", "Brice Fotso", "teacher", "Bafoussam"],
  ["u-mireille", "Mireille Atangana", "learner", "Yaoundé"],
  ["u-samuel", "Samuel Nkwenti", "teacher", "Bamenda"],
  ["u-ibrahim", "Ibrahim Hamadou", "teacher", "Garoua"],
  ["u-chantal", "Chantal Ewodo", "learner", "Paris"],
  ["u-junior", "Junior Kamga", "learner", "Montréal"],
  ["u-grace", "Grace Ayuk", "learner", "Houston"],
  ["u-paul", "Paul Essomba", "learner", "Douala"],
  ["u-nadia", "Nadia Bello", "learner", "Bruxelles"],
  ["u-thierry", "Thierry Owona", "learner", "Yaoundé"],
  ["u-larissa", "Larissa Djoko", "learner", "Lyon"],
  ["u-aminatou", "Aminatou Sali", "learner", "Maroua"],
  ["u-eric", "Eric Fon", "learner", "London"],
  ["u-solange", "Solange Mvogo", "learner", "Berlin"],
  ["u-patrick", "Patrick Nana", "learner", "Kribi"],
  ["u-joelle", "Joëlle Tchinda", "learner", "Toronto"],
  ["u-desire", "Désiré Abena", "learner", "Douala"],
  ["u-rose", "Rose Eyenga", "teacher", "Ebolowa"],
  ["u-blaise", "Blaise Nkeng", "learner", "Limbe"],
  ["u-flore", "Flore Manga", "learner", "Genève"],
];

function slugEmail(name: string) {
  const plain = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(" ");
  return `${plain[0]}.${plain[plain.length - 1]}@example.com`;
}

function buildUsers(now: number): AdminUser[] {
  const r = rng(7);
  return PEOPLE.map(([id, name, role, city], i) => ({
    id,
    name,
    email: slugEmail(name),
    role,
    city,
    joinedAt: ago(24 * (8 + Math.floor(r() * 300)), now),
    lessons: role === "teacher" ? 12 + Math.floor(r() * 180) : Math.floor(r() * 40),
    suspended: i === 20,
    suspendedNote: i === 20 ? "Repeated no-shows and abusive messages to two teachers." : undefined,
  }));
}

function lessonRef(r: () => number) {
  return `NK-${Math.floor(r() * 0xffffffff).toString(16).toUpperCase().padStart(8, "0")}`;
}

/** The open items, written by hand so the detail panel has something real to read. */
function openItems(now: number): QueueItem[] {
  const r = rng(11);
  const reports: Report[] = [
    {
      kind: "report", id: "r-1041", reporterId: "u-chantal", reportedUserId: "u-samuel",
      lessonRef: lessonRef(r), lessonTopic: "Ghomala' : les salutations",
      reason: "scam", status: "open", createdAt: ago(27.5, now),
      detail:
        "Le professeur m'a demandé de payer les prochaines leçons directement par MTN MoMo, " +
        "« pour éviter les frais de l'application ». Il a écrit son numéro dans le tableau.",
    },
    {
      kind: "report", id: "r-1042", reporterId: "u-henriette", reportedUserId: "u-blaise",
      lessonRef: lessonRef(r), lessonTopic: "Bassa : la famille",
      reason: "harassment", status: "open", createdAt: ago(19, now),
      detail:
        "The learner joined late, then kept making comments about my appearance after I asked him to stop. " +
        "I ended the lesson after 20 minutes.",
    },
    {
      kind: "report", id: "r-1043", reporterId: "u-junior", reportedUserId: "u-brice",
      lessonRef: lessonRef(r), lessonTopic: "Medumba : les nombres",
      reason: "noshow", status: "open", createdAt: ago(6, now),
      detail: "Le professeur n'est jamais venu. J'ai attendu 25 minutes dans la salle.",
    },
    {
      kind: "report", id: "r-1044", reporterId: "u-grace", reportedUserId: "u-kevin",
      lessonRef: lessonRef(r), lessonTopic: "Pidgin for the workplace",
      reason: "inappropriate", status: "open", createdAt: ago(2.2, now),
      detail: "He shared his screen with another tab open that had content not suitable for a lesson.",
    },
  ];
  const flags: Flag[] = [
    {
      kind: "flag", id: "f-2207", subjectType: "message", userId: "u-samuel",
      category: "off_platform_payment", score: 0.9, source: "heuristic", status: "open",
      createdAt: ago(25, now),
      excerpt: "Pour la suite tu peux m'envoyer par momo directement, c'est moins cher pour nous deux",
    },
    {
      kind: "flag", id: "f-2208", subjectType: "message", userId: "u-paul",
      category: "contact_exchange", score: 0.6, source: "heuristic", status: "open",
      createdAt: ago(14, now),
      excerpt: "Ajoute-moi sur WhatsApp, 6 77 •• •• •• , on parle plus vite",
    },
    {
      kind: "flag", id: "f-2209", subjectType: "profile", userId: "u-rose",
      category: "contact_exchange", score: 0.55, source: "heuristic", status: "open",
      createdAt: ago(9, now),
      excerpt: "Bio: « Disponible aussi sur Telegram pour les cours du soir »",
    },
    {
      kind: "flag", id: "f-2210", subjectType: "message", userId: "u-blaise",
      category: "harassment", score: 0.7, source: "heuristic", status: "open",
      createdAt: ago(18.5, now),
      excerpt: "t'es vraiment stupide si tu crois que je vais m'excuser",
    },
    {
      kind: "flag", id: "f-2211", subjectType: "media", userId: "u-ibrahim",
      category: "sexual", score: 0.41, source: "hosted", status: "open",
      createdAt: ago(1, now),
      excerpt: "Lesson recording “Fulfulde 3”, frame at 04:12 (low confidence)",
    },
  ];
  return [...reports, ...flags];
}

/** Two weeks of resolved history, generated, for the chart and the closed tabs. */
function history(now: number, users: AdminUser[]): QueueItem[] {
  const r = rng(23);
  const reasons: Report["reason"][] = ["harassment", "inappropriate", "noshow", "noshow", "scam", "hate"];
  const cats: Flag["category"][] = ["contact_exchange", "contact_exchange", "off_platform_payment", "harassment", "sexual"];
  const moderators = ["Aïcha Ndongo", "Martin Ekane"];
  const items: QueueItem[] = [];
  for (let day = 13; day >= 0; day--) {
    const reportsToday = Math.floor(r() * 4) + (day % 7 === 1 ? 2 : 0);
    const flagsToday = Math.floor(r() * 5) + 1;
    for (let k = 0; k < reportsToday + flagsToday; k++) {
      const age = day * 24 + 26 + r() * 20; // always older than the open items
      const took = 1 + r() * 20;
      const status = r() < 0.55 ? "actioned" : "dismissed";
      const by = moderators[Math.floor(r() * moderators.length)];
      const pick = () => users[Math.floor(r() * users.length)].id;
      const base = {
        id: "",
        status,
        createdAt: ago(age, now),
        resolvedAt: ago(age - took, now),
        resolvedBy: by,
        note: status === "actioned" ? "Warned the user." : "No breach of the rules.",
      } as const;
      if (k < reportsToday) {
        items.push({
          ...base,
          kind: "report",
          id: `r-${900 + items.length}`,
          reporterId: pick(),
          reportedUserId: pick(),
          lessonRef: lessonRef(r),
          lessonTopic: "Lesson",
          reason: reasons[Math.floor(r() * reasons.length)],
          detail: "(archived report)",
        });
      } else {
        items.push({
          ...base,
          kind: "flag",
          id: `f-${2000 + items.length}`,
          subjectType: "message",
          userId: pick(),
          category: cats[Math.floor(r() * cats.length)],
          score: Math.round((0.5 + r() * 0.45) * 100) / 100,
          source: "heuristic",
          excerpt: "(archived message)",
        });
      }
    }
  }
  return items;
}

function buildApplications(now: number): Application[] {
  return [
    {
      id: "app-31", userId: "u-mireille", languages: ["Ewondo", "Français"], basins: ["Centre"],
      documents: [{ name: "CNI_recto_verso.pdf", kind: "id" }, { name: "Licence_lettres_modernes.pdf", kind: "diploma" }],
      introVideoSeconds: 94, submittedAt: ago(30, now), status: "pending",
      bio: "Institutrice pendant 11 ans à Yaoundé. J'enseigne l'ewondo aux enfants de la diaspora, avec des chansons et des contes.",
    },
    {
      id: "app-32", userId: "u-patrick", languages: ["Batanga", "English"], basins: ["Sud"],
      documents: [{ name: "national_id.jpg", kind: "id" }],
      introVideoSeconds: 61, submittedAt: ago(52, now), status: "pending",
      bio: "Batanga speaker from Kribi, teaching adults who want to talk with their grandparents.",
    },
    {
      id: "app-33", userId: "u-aminatou", languages: ["Fulfulde", "Français", "Arabe"], basins: ["Nord", "Adamaoua"],
      documents: [{ name: "CNI.pdf", kind: "id" }, { name: "Attestation_enseignement.pdf", kind: "other" }],
      introVideoSeconds: null, submittedAt: ago(8, now), status: "pending",
      bio: "Professeur de fulfulde à Garoua. Cours pour débutants et pour la préparation aux voyages.",
    },
    {
      id: "app-28", userId: "u-rose", languages: ["Bulu"], basins: ["Sud"],
      documents: [{ name: "CNI.pdf", kind: "id" }], introVideoSeconds: 120,
      submittedAt: ago(24 * 9, now), status: "approved", reviewedAt: ago(24 * 8, now),
      reviewedBy: "Martin Ekane", note: "ID matches. Clear video.",
      bio: "Conteuse et enseignante de bulu à Ebolowa.",
    },
  ];
}

function buildPayouts(now: number): Payout[] {
  return [
    { id: "po-301", teacherId: "u-henriette", amountXaf: 84000, destination: "mtn_momo", maskedNumber: "6•• •• •• 41", status: "requested", requestedAt: ago(20, now) },
    { id: "po-302", teacherId: "u-estelle", amountXaf: 56000, destination: "orange_money", maskedNumber: "6•• •• •• 07", status: "requested", requestedAt: ago(33, now) },
    { id: "po-303", teacherId: "u-kevin", amountXaf: 31500, destination: "mtn_momo", maskedNumber: "6•• •• •• 92", status: "failed", requestedAt: ago(24 * 4, now), error: "Fapshi: payout service balance too low" },
    { id: "po-304", teacherId: "u-brice", amountXaf: 42000, destination: "mtn_momo", maskedNumber: "6•• •• •• 18", status: "processing", providerRef: "po-tx-8f31c2", requestedAt: ago(26, now), sentAt: ago(2, now) },
    { id: "po-298", teacherId: "u-henriette", amountXaf: 112000, destination: "mtn_momo", maskedNumber: "6•• •• •• 41", status: "paid", providerRef: "po-tx-77a0d4", requestedAt: ago(24 * 8, now), sentAt: ago(24 * 7, now) },
    { id: "po-297", teacherId: "u-rose", amountXaf: 27000, destination: "orange_money", maskedNumber: "6•• •• •• 63", status: "paid", providerRef: "po-tx-77a0d9", requestedAt: ago(24 * 8, now), sentAt: ago(24 * 7, now) },
  ];
}

// Same prices as backend/app/api/v1/routes/payments.py PACKAGES.
const PACKAGES = { trial: [2000, 1], pack5: [30000, 5], pack10: [55000, 10] } as const;

function buildPayments(now: number, users: AdminUser[]): Payment[] {
  const r = rng(41);
  const learners = users.filter((u) => u.role === "learner");
  const ids = ["trial", "pack5", "pack5", "pack10"] as const;
  const out: Payment[] = [];
  for (let i = 0; i < 26; i++) {
    const packageId: keyof typeof PACKAGES = ids[Math.floor(r() * ids.length)];
    const roll = r();
    const age = i * 11 + r() * 8;
    out.push({
      id: `pay-${5100 + i}`,
      userId: learners[Math.floor(r() * learners.length)].id,
      packageId,
      amountXaf: PACKAGES[packageId][0],
      credits: PACKAGES[packageId][1],
      status: i < 2 ? "pending" : roll < 0.8 ? "successful" : roll < 0.92 ? "failed" : "expired",
      providerRef: `tx-${Math.floor(r() * 1e10).toString(36)}`,
      payerPhone: `6•• •• •• ${String(10 + Math.floor(r() * 89))}`,
      createdAt: ago(age, now),
      settledAt: i < 2 ? undefined : ago(age - 0.05 - r() * 0.2, now),
    });
  }
  return out;
}

function buildAudit(now: number, queue: QueueItem[]): AuditEntry[] {
  const seeded: AuditEntry[] = queue
    .filter((q) => q.status !== "open" && q.resolvedAt)
    .slice(-12)
    .map((q, i) => ({
      id: `a-seed-${i}`,
      at: q.resolvedAt!,
      actor: q.resolvedBy!,
      action: q.status === "actioned" ? "queue.actioned" : "queue.dismissed",
      target: q.id,
      note: q.note ?? "",
    }));
  seeded.push(
    { id: "a-seed-s", at: ago(24 * 3, now), actor: "Aïcha Ndongo", action: "user.suspended", target: "u-desire", note: "Repeated no-shows and abusive messages to two teachers." },
    { id: "a-seed-t", at: ago(24 * 8, now), actor: "Martin Ekane", action: "application.approved", target: "app-28", note: "ID matches. Clear video." },
  );
  return seeded.sort((a, b) => b.at.localeCompare(a.at));
}

export function buildState(now = Date.now()): AdminState {
  const users = buildUsers(now);
  const queue = [...openItems(now), ...history(now, users)];
  return {
    me: { name: "Aïcha Ndongo", email: "aicha@nexly.dev" },
    users,
    queue,
    applications: buildApplications(now),
    payouts: buildPayouts(now),
    payments: buildPayments(now, users),
    audit: buildAudit(now, queue),
  };
}
