/* Domain types returned by the API.
 *
 * Every string here is ALREADY RESOLVED to the requested locale — screens never
 * see a `Localized` object. The backend resolves copy via `Accept-Language`. */

import type { IconName } from "@/components/ui";

export type Locale = "en" | "fr";

/** A string that exists in both locales. Fixtures use this; DTOs never do. */
export type Localized = { en: string; fr: string };

export type RequestOptions = { locale: Locale };

/* ---------- Auth ---------- */

export type AuthToken = { access_token: string; token_type: string };

/* ---------- Catalogue ---------- */

export type Language = {
  slug: string;
  name: string;
  region: string;
  /** "heritage": a Cameroonian language. "international": French, English, German. */
  kind: "heritage" | "international";
  /** Published teachers who teach it. */
  tutors: number;
  blurb: string;
  icon: IconName;
  popular: boolean;
};

export type Skill = { label: string; level: string };

export type Teacher = {
  id: string;
  name: string;
  /** Portrait URL. Optional: the UI falls back to initials. */
  avatar?: string;
  headline: string;
  city: string;
  badge: string;
  badgeIcon: IconName;
  rating: number;
  reviews: number;
  skills: Skill[];
  tags: string[];
  availability: { label: string; value: string; note: string; icon: IconName };
  trial: string;
  sampleLabel: string;
  /** The introduction video, when there is one. */
  introVideo?: string | null;
  sampleIcon: IconName;
  languages: string[];
  credential: string;
  bio: string;
};

export type Review = {
  id: string;
  name: string;
  rating: number;
  text: string;
  when: string;
};

export type DiscoveryFilter = { id: string; label: string };

/* ---------- Learner ---------- */

export type Onboarding = {
  languages: Language[];
  motivations: { id: string; label: string }[];
  levels: { code: string; label: string; hint: string }[];
};

export type Course = {
  id: string;
  title: string;
  teacher: string;
  lessons: number;
  completed: number;
  minutes: number;
  level: string;
  enrolled: boolean;
  cover?: string | null;
  language: string;
};

export type CourseLesson = {
  id: string;
  position: number;
  title: string;
  minutes: number;
  done: boolean;
  /** Null until the teacher has uploaded the recording. */
  assetId: string | null;
};

export type CourseDetail = {
  id: string;
  title: string;
  teacher: string;
  teacherId: string;
  level: string;
  language: string;
  description: string;
  minutes: number;
  enrolled: boolean;
  completed: number;
  lessons: CourseLesson[];
  /** The tone drill attached to the course, if any. */
  quizId: string | null;
};

export type GroupSession = {
  id: string;
  topic: string;
  teacher: string;
  teacherId: string;
  /** ISO date (YYYY-MM-DD) in the learner's timezone. */
  date: string;
  time: string;
  tz: string;
  duration: number;
  capacity: number;
  booked: number;
  seatsLeft: number;
  joined: boolean;
  /** Leaving now would give the credit back. */
  refundable: boolean;
  avatar?: string | null;
  language: string;
  level: string;
};

export type GroupSessionDetail = GroupSession & {
  description: string;
  teacherHeadline: string;
  /** First names of the people coming. */
  people: string[];
  /** The viewer teaches it. */
  mine: boolean;
  joinable: boolean;
  status: LessonStatus | "over";
};

/** `day` and `time` are in the teacher's own time zone. */
export type GroupInput = {
  topic: string;
  description: string;
  language: string;
  level: string;
  day: string;
  time: string;
  duration: number;
  capacity: number;
};

export type AppNotification = {
  id: string;
  icon: IconName;
  title: string;
  body: string;
  /** ISO date and time of day, in the reader's time zone. */
  day: string;
  clock: string;
  unread: boolean;
  target: {
    kind: "lesson" | "group" | "schedule" | "earnings" | "application" | "teacher" | "pass";
    id: string;
  };
};

export type BlockedPerson = { id: string; name: string; avatar?: string | null; since: string };

export type NotificationPrefs = { messages: boolean; reminders: boolean; marketing: boolean };

export type AccountSettings = {
  name: string;
  email: string;
  timezone: string;
  locale: Locale;
  avatar?: string | null;
  /** False for an account that has only ever used Google or Apple. */
  hasPassword: boolean;
  notifications: NotificationPrefs;
};

export type AccountSettingsUpdate = Partial<
  Pick<AccountSettings, "name" | "timezone" | "locale" | "notifications">
>;

export type Lesson = {
  id: string;
  teacher: string;
  teacherId: string;
  avatar?: string;
  topic: string;
  date: string;
  /** ISO date in the learner's time zone. */
  day: string;
  time: string;
  tz: string;
  duration: number;
  status: LessonStatus;
  statusLabel: string;
  kind: "single" | "group";
  /** The classroom is open now. */
  joinable: boolean;
};

export type LessonStatus = "confirmed" | "pending" | "completed" | "cancelled";

export type LessonMaterial = {
  id: string;
  label: string;
  meta: string;
  icon: IconName;
  /** The file behind the row, opened through getPlayback. */
  assetId?: string | null;
};

/** The full lesson record behind a row in the upcoming list. */
export type LessonDetail = {
  id: string;
  topic: string;
  /** 16:9 cover art. Optional -- the header falls back to a flat surface. */
  cover?: string;
  teacher: string;
  teacherId: string;
  avatar?: string;
  teacherHeadline: string;
  date: string;
  /** ISO date in the learner's time zone. */
  day: string;
  time: string;
  endTime: string;
  tz: string;
  duration: number;
  status: LessonStatus;
  statusLabel: string;
  language: string;
  level: string;
  lessonType: string;
  /** True once the classroom is open; drives Join vs a countdown. */
  joinable: boolean;
  kind: "single" | "group";
  /** Can still be cancelled or moved without losing the credit. */
  changeable: boolean;
  countdown: string;
  objectives: string[];
  materials: LessonMaterial[];
  teacherNote: string;
  policy: string;
};

export type MessageAttachment = { assetId: string; name: string; contentType: string };

export type Message = {
  from: "me" | "them";
  text: string;
  /** For the conversation list: "14:05", "Yesterday" or "03/12". */
  time: string;
  /** In the thread itself: the ISO date and the time of day. */
  day: string;
  clock: string;
  attachment?: MessageAttachment | null;
};

export type Thread = {
  id: string;
  teacherId: string;
  name: string;
  avatar?: string;
  preview: string;
  time: string;
  unread: number;
  messages: Message[];
  studentId: string;
  /** The viewer is the teacher in this conversation. */
  asTeacher: boolean;
  /** The other person's user id, for unblocking. */
  personId: string;
  /** Either side has blocked the other: nothing can be sent. */
  blocked: boolean;
  blockedByMe: boolean;
};

export type Student = {
  name: string;
  level: string;
  streak: number;
  minutesLearned: number;
  lessonsTaken: number;
  languages: string[];
  passCredits: number;
  /** Also teaches: show the way to the teacher space. */
  isTeacher: boolean;
  avatar?: string | null;
  unreadNotifications: number;
};

/** `date` and `slots` are clock times in `tz`; send `tz` back when booking. */
export type DaySlots = { day: string; date: string; slots: string[]; tz: string };

export type LessonType = { id: string; label: string; duration: number; note: string };

/* ---------- Teacher ---------- */

export type TeacherProfile = {
  /** Public profile slug, for the shareable link. */
  id: string;
  /** Off: bookings arrive pending and wait for accept/decline. */
  autoAccept: boolean;
  name: string;
  firstName: string;
  badge: string;
  status: string;
  rating: number;
  reviews: number;
  hoursThisMonth: number;
  sessionsToday: number;
  sessionsDone: number;
  sessionsUpcoming: number;
  learners: number;
  avatar?: string | null;
  /** Learners can find the page: approved, visible and filled in. */
  listed: boolean;
  hidden: boolean;
};

/** How well a teacher speaks a language they teach. */
export type Fluency = "native" | "fluent" | "advanced";
export type TaughtLanguage = { slug: string; name: string; level: Fluency };
export type TaughtLanguageInput = { slug: string; level: Fluency };

/** The teacher's own view of their public page. */
export type TeacherEdit = {
  id: string;
  name: string;
  avatar?: string | null;
  headline: string;
  bio: string;
  credential: string;
  city: string;
  languages: TaughtLanguage[];
  introVideo?: string | null;
  hidden: boolean;
  listed: boolean;
};

export type TeacherEditInput = Partial<
  Pick<TeacherEdit, "headline" | "bio" | "credential" | "city" | "hidden">
> & { languages?: TaughtLanguageInput[]; introVideoAssetId?: string };

/** A booking waiting for the teacher's yes or no. */
export type LessonRequest = {
  id: string;
  student: string;
  studentId: string;
  avatar?: string | null;
  topic: string;
  day: string;
  clock: string;
  duration: number;
};

/** One month of earnings with a PDF statement; `month` is "2026-09". */
export type StatementMonth = { month: string; label: string; total: number; sessions: number };

export type NextSession = {
  /** The lesson id, which is also the classroom id. */
  id: string;
  studentId: string;
  inMinutes: number;
  at: string;
  latency: string;
  student: string;
  level: string;
  topic: string;
  progress: string;
  /** A group session has no single learner: `student` and `studentId` are empty. */
  kind: "single" | "group";
  joinable: boolean;
};

export type SlotState = "done" | "next" | "booked" | "open" | "blocked" | "pending";

export type Slot = {
  id: string;
  /** The lesson in this slot, if booked: needed to accept or decline it. */
  lessonId?: string | null;
  start: string;
  end: string;
  state: SlotState;
  student?: string;
  studentMeta?: string;
  title: string;
  note?: string;
  noteIcon?: IconName;
  statusLabel: string;
  studentId?: string | null;
  group: boolean;
  /** "3/6": how many seats of a group session are taken. */
  seats?: string | null;
};

export type WeekDay = {
  day: string;
  date: string;
  today: boolean;
  lessons: number;
  /** Times still open for booking. */
  open: number;
};

export type RosterStatus = "active" | "pending" | "new" | "inactive";

export type Learner = {
  id: string;
  name: string;
  avatar?: string | null;
  course: string;
  status: RosterStatus;
  statusLabel: string;
  progressLabel: string;
  progress?: number;
  when: string;
  whenIcon: IconName;
  note?: string;
  noteKind?: "text" | "audio" | "goal" | "info";
  attachment?: { label: string; duration: string };
};

export type LearnerLessonRow = {
  id: string;
  topic: string;
  date: string;
  time: string;
  status: string;
};

export type LearnerDetail = {
  learner: Learner;
  level: string;
  lessonsCompleted: number;
  lessonsUpcoming: number;
  lessons: LearnerLessonRow[];
  threadId: string | null;
};

export type LearnerNoteKind = "text" | "goal" | "info";

export type RosterFilter = { id: string; label: string; count: number };

export type Resource = { id: string; icon: IconName; title: string; hint: string };

/** A file in the teacher's library, ready to attach to any lesson. */
export type LibraryMaterial = {
  assetId: string;
  name: string;
  icon: IconName;
  /** Human size, e.g. "1.2 MB". */
  meta: string;
  /** How many of the teacher's lessons it is attached to. */
  usedIn: number;
};

export type Wallet = {
  available: number;
  escrow: number;
  /** In a payout that has not landed yet. */
  inTransit: number;
  monthTotal: number;
  sessionsCompleted: number;
  nextAutoPayout: string;
  monthLabel: string;
  trend: string;
};

export type PayoutAccount = {
  id: string;
  initial: string;
  name: string;
  tag: string;
  masked: string;
  verified: boolean;
  isDefault: boolean;
  /** ISO time a new account can first receive money; null when it already can. */
  availableFrom?: string | null;
  /** Added before the full number was kept: it has to be added again. */
  needsReAdd: boolean;
};

export type PayoutProvider = "mtn_momo" | "orange_money";

export type RevenuePoint = { label: string; value: number };

export type RevenueSource = { id: string; label: string; share: number; amount: number };

export type Movement = {
  id: string;
  icon: IconName;
  title: string;
  meta: string;
  amount: number;
  state: string;
};

export type Earnings = {
  wallet: Wallet;
  accounts: PayoutAccount[];
  weekly: RevenuePoint[];
  sources: RevenueSource[];
  movements: Movement[];
};

/* ---------- Application ---------- */

export type ApplicationStep = { label: string; done: boolean; current: boolean };

export type ApplicationField = "headline" | "bio" | "city" | "languages" | "video" | "charter";

export type Application = {
  status: "draft" | "pending" | "approved" | "rejected";
  /** Why it was not approved, from the reviewer. */
  note: string;
  steps: ApplicationStep[];
  profile: { headline: string; bio: string; city: string; credential: string; avatar?: string | null };
  languages: TaughtLanguage[];
  charterAccepted: boolean;
  missing: ApplicationField[];
  minBioChars: number;
  video: {
    /** Set once an intro video has been uploaded and attached. */
    assetId?: string | null;
    duration: string;
    quality: string;
    audio: string;
    file: string;
    size: string;
  };
  guidance: string[];
};

/** Saves a draft: only the fields sent change. */
export type ApplicationInput = Partial<{
  headline: string;
  bio: string;
  city: string;
  credential: string;
  languages: TaughtLanguageInput[];
  charter: boolean;
}>;

/* ---------- Live session ---------- */

export type VocabItem = { word: string; gloss: string };

export type SessionNote = { from: "teacher" | "me"; author: string; text: string };

export type ClassroomSession = {
  id: string;
  /** The viewer's part in it. */
  role: "teacher" | "student";
  teacher: string;
  student: string;
  /** 0 once it has started. */
  startsInSeconds: number;
  elapsedSeconds: number;
  lengthSeconds: number;
  latency: string;
  boardTitle: string;
  vocab: VocabItem[];
  phoneticGuide: { target: string; ipa: string; hint: string };
  notes: SessionNote[];
};

/* ---------- Review ---------- */

/** LiveKit connection details plus the session state the room opens with. */
export type ClassroomJoin = {
  url: string;
  token: string;
  room: string;
  identity: string;
  session: ClassroomSession;
};

export type SessionSummary = {
  id: string;
  teacher: string;
  teacherId: string;
  avatar?: string | null;
  credential: string;
  duration: number;
  subject: string;
  when: string;
  highlights: { id: string; label: string }[];
  remainingSessions: number;
};

/* ---------- Quiz ---------- */

export type QuizOption = { key: "A" | "B" | "C"; word: string; tone: string; meaning: string };

export type Question = {
  id: string;
  prompt: string;
  instruction: string;
  speaker: { name: string; credential: string };
  toneHint: { high: string; low: string };
  clipLength: string;
  /** Pronunciation clip; null until one has been recorded. */
  audioAssetId?: string | null;
  options: QuizOption[];
  correct: "A" | "B" | "C";
  xp: number;
  successLabel: string;
  successHint: string;
  fact: { title: string; body: string };
};

export type Quiz = {
  id: string;
  title: string;
  hearts: number;
  startingXp: number;
  /** Index the drill opens on, so deep links can resume mid-exercise. */
  startIndex: number;
  questions: Question[];
};

/* ---------- Safety ---------- */

export type ReportReason = { id: string; label: string; detail: string };

export type ReportContext = {
  promise: string;
  /** `subject` and `when` are empty when the report is about a conversation. */
  target: { person: string; avatar?: string | null; role: string; subject: string; when: string };
  reasons: ReportReason[];
  minDetailChars: number;
  /** Someone can be blocked along with the report. */
  canBlock: boolean;
};

/** Where the report was started from. */
export type ReportSource = { kind: "session" | "thread"; id: string };

/* ---------- Media ---------- */

export type MediaKind =
  | "lesson_intro"
  | "course_lesson"
  | "homework_audio"
  | "report_evidence"
  | "message_attachment"
  | "lesson_material"
  | "quiz_audio"
  | "avatar";

export type UploadTicket = {
  assetId: string;
  uploadUrl: string;
  headers: Record<string, string>;
  expiresIn: number;
};

export type MediaAsset = {
  id: string;
  kind: MediaKind;
  status: string;
  contentType: string;
  sizeBytes: number;
  durationSeconds: number;
};

export type MediaPlayback = { assetId: string; url: string; expiresIn: number };

/* ---------- The contract ---------- */

/** Implemented by the mock adapter today and by the HTTP adapter later.
 *  Everything is async so swapping in real network calls changes nothing. */
export type NexlyApi = {
  /** Accounts can be created in the app as well as on the website. */
  register(input: { name: string; email: string; password: string }, o: RequestOptions): Promise<AuthToken>;
  /** Anonymises the account and ends every session (App Store 5.1.1(v)). */
  deleteAccount(): Promise<void>;
  login(input: { email: string; password: string }, o: RequestOptions): Promise<AuthToken>;
  /** Emails a link to choose a new password. Says nothing about whether the
   *  address has an account. */
  forgotPassword(input: { email: string }): Promise<void>;
  /** Both sign out every other device and return a fresh session. */
  resetPassword(input: { token: string; password: string }): Promise<AuthToken>;
  changePassword(input: { current: string; password: string }): Promise<AuthToken>;
  signInWithGoogle(input: { idToken: string }, o: RequestOptions): Promise<AuthToken>;
  /** Apple sends the display name only on first authorisation, so forward it. */
  signInWithApple(input: { idToken: string; name?: string }, o: RequestOptions): Promise<AuthToken>;

  getSettings(o: RequestOptions): Promise<AccountSettings>;
  updateSettings(input: AccountSettingsUpdate, o: RequestOptions): Promise<AccountSettings>;

  setAvatar(input: { assetId: string }): Promise<{ avatar: string | null }>;
  removeAvatar(): Promise<{ avatar: string | null }>;

  listNotifications(o: RequestOptions): Promise<AppNotification[]>;
  markNotificationsRead(): Promise<void>;

  listBlocked(): Promise<BlockedPerson[]>;
  blockFromThread(threadId: string): Promise<void>;
  unblock(userId: string): Promise<void>;

  getOnboarding(o: RequestOptions): Promise<Onboarding>;
  saveOnboarding(input: { language: string; goals: string[]; level: string }): Promise<void>;

  listTeachers(o: RequestOptions & { query?: string; filter?: string }): Promise<Teacher[]>;
  getTeacher(id: string, o: RequestOptions): Promise<Teacher | null>;
  listReviews(teacherId: string, o: RequestOptions): Promise<Review[]>;
  listDiscoveryFilters(o: RequestOptions): Promise<DiscoveryFilter[]>;

  getStudent(o: RequestOptions): Promise<Student>;
  listCourses(o: RequestOptions): Promise<Course[]>;
  getCourse(id: string, o: RequestOptions): Promise<CourseDetail | null>;
  enrollInCourse(id: string, o: RequestOptions): Promise<CourseDetail>;
  recordCourseProgress(input: { courseId: string; completed: number }, o: RequestOptions): Promise<CourseDetail>;
  listGroupSessions(o: RequestOptions): Promise<GroupSession[]>;
  getGroupSession(id: string, o: RequestOptions): Promise<GroupSessionDetail>;
  joinGroupSession(id: string): Promise<{ id: string; seatsLeft: number }>;
  leaveGroupSession(id: string): Promise<{ id: string; seatsLeft: number; refunded: boolean }>;
  listUpcomingLessons(o: RequestOptions): Promise<Lesson[]>;
  getLesson(id: string, o: RequestOptions): Promise<LessonDetail | null>;
  listPastLessons(o: RequestOptions): Promise<Lesson[]>;
  /** `refunded`: whether the Pass credit came back (free until 4 h before). */
  cancelLesson(lessonId: string): Promise<{ refunded: boolean }>;
  moveLesson(input: { lessonId: string; date: string; slot: string; tz: string }): Promise<{ id: string }>;
  listThreads(o: RequestOptions): Promise<Thread[]>;
  /** The conversation with a teacher, started if there is none yet. */
  openThread(teacherId: string, o: RequestOptions): Promise<Thread>;
  getThread(id: string, o: RequestOptions): Promise<Thread | null>;
  /** Returns the updated thread, not the whole list: the only caller is the
   *  open conversation, and resending every thread per message is wasteful. */
  sendMessage(
    threadId: string,
    text: string,
    o: RequestOptions,
    attachment?: { assetId: string; name: string },
  ): Promise<Thread>;

  /** Teacher ids the learner saved, most recent first. */
  listFavorites(): Promise<string[]>;
  saveFavorite(teacherId: string): Promise<void>;
  removeFavorite(teacherId: string): Promise<void>;

  getAvailability(teacherId: string, o: RequestOptions): Promise<DaySlots[]>;
  listLessonTypes(o: RequestOptions): Promise<LessonType[]>;
  createBooking(input: {
    teacherId: string;
    type: string;
    date: string;
    slot: string;
    tz: string;
  }): Promise<{ id: string }>;

  getTeacherProfile(o: RequestOptions): Promise<TeacherProfile>;
  getNextSession(o: RequestOptions): Promise<NextSession | null>;
  getTeacherEdit(o: RequestOptions): Promise<TeacherEdit>;
  /** Text is saved in the language of `o`. */
  updateTeacherEdit(input: TeacherEditInput, o: RequestOptions): Promise<TeacherEdit>;
  /** `start`: any ISO date in the week; empty means this week. */
  getWeek(start: string, o: RequestOptions): Promise<WeekDay[]>;
  /** Bookings waiting for an answer, on any day. */
  listRequests(o: RequestOptions): Promise<LessonRequest[]>;
  listOwnGroups(o: RequestOptions): Promise<GroupSession[]>;
  createGroup(input: GroupInput, o: RequestOptions): Promise<GroupSession>;
  /** Everyone who joined gets their credit back. */
  cancelGroup(id: string): Promise<void>;
  /** `date` is ISO (YYYY-MM-DD); empty means today in the teacher's zone. */
  listSlots(date: string, o: RequestOptions): Promise<Slot[]>;
  /** Opens slots on one day; `times` are HH:MM in the teacher's zone. */
  addSlots(input: { day: string; times: string[]; repeatWeeks?: number }, o: RequestOptions): Promise<Slot[]>;
  deleteSlot(id: string, o: RequestOptions): Promise<Slot[]>;
  blockSlot(id: string, o: RequestOptions): Promise<Slot[]>;
  updateTeacherSettings(input: { autoAccept: boolean }): Promise<{ autoAccept: boolean }>;
  /** Both return the slots of the lesson's day. */
  acceptLesson(lessonId: string, o: RequestOptions): Promise<Slot[]>;
  declineLesson(lessonId: string, o: RequestOptions): Promise<Slot[]>;
  /** The learner always gets their credit back. */
  teacherCancelLesson(lessonId: string, o: RequestOptions): Promise<Slot[]>;
  addLessonMaterial(
    input: { lessonId: string; assetId: string; label: string },
    o: RequestOptions,
  ): Promise<Slot[]>;
  /** The teacher's courses and quizzes, with what is recorded so far. */
  getTeacherContent(o: RequestOptions): Promise<TeacherContent>;
  attachCourseLessonVideo(
    input: { lessonId: string; assetId: string },
    o: RequestOptions,
  ): Promise<TeacherContent>;
  attachQuestionAudio(
    input: { quizId: string; questionId: string; assetId: string },
    o: RequestOptions,
  ): Promise<TeacherContent>;
  // Authoring. Each returns the refreshed content.
  createCourse(input: CourseInput, o: RequestOptions): Promise<TeacherContent>;
  updateCourse(input: { courseId: string; patch: CoursePatch }, o: RequestOptions): Promise<TeacherContent>;
  deleteCourse(courseId: string, o: RequestOptions): Promise<TeacherContent>;
  addCourseLesson(input: { courseId: string } & CourseLessonInput, o: RequestOptions): Promise<TeacherContent>;
  updateCourseLesson(input: { lessonId: string; patch: Partial<CourseLessonInput> }, o: RequestOptions): Promise<TeacherContent>;
  deleteCourseLesson(lessonId: string, o: RequestOptions): Promise<TeacherContent>;
  createQuiz(input: { courseId: string; title: string }, o: RequestOptions): Promise<TeacherContent>;
  deleteQuiz(quizId: string, o: RequestOptions): Promise<TeacherContent>;
  addQuizQuestion(
    input: { quizId: string; question: QuizQuestionInput },
    o: RequestOptions,
  ): Promise<TeacherContent>;
  deleteQuizQuestion(input: { quizId: string; questionId: string }, o: RequestOptions): Promise<TeacherContent>;
  /** A short-lived link to a month's PDF ("2026-09"), openable in a browser. */
  getStatementLink(month: string): Promise<{ url: string; expiresIn: number }>;
  listStatements(o: RequestOptions): Promise<StatementMonth[]>;
  listMovements(o: RequestOptions): Promise<Movement[]>;
  addPayoutAccount(input: { provider: PayoutProvider; number: string }): Promise<PayoutAccount[]>;
  removePayoutAccount(id: string): Promise<void>;
  setDefaultPayoutAccount(id: string): Promise<PayoutAccount[]>;
  unblockSlot(id: string, o: RequestOptions): Promise<Slot[]>;
  listLearners(o: RequestOptions & { status?: string; query?: string }): Promise<Learner[]>;
  getLearner(id: string, o: RequestOptions): Promise<LearnerDetail | null>;
  saveLearnerNote(
    input: { learnerId: string; body: string; kind: LearnerNoteKind },
    o: RequestOptions,
  ): Promise<LearnerDetail>;
  listRosterFilters(o: RequestOptions): Promise<RosterFilter[]>;
  listTeacherResources(o: RequestOptions): Promise<Resource[]>;
  /** The teacher's uploaded lesson files, newest first. */
  listTeacherMaterials(o: RequestOptions): Promise<LibraryMaterial[]>;
  getEarnings(o: RequestOptions): Promise<Earnings>;
  /** `amount` is what was actually sent: whole sessions only, so it can be
   *  less than what was asked for. */
  requestPayout(input: { accountId: string; amount: number }): Promise<{ ref: string; amount: number }>;

  getApplication(o: RequestOptions): Promise<Application>;
  saveApplication(input: ApplicationInput, o: RequestOptions): Promise<Application>;
  submitApplication(): Promise<{ status: "pending" }>;
  attachApplicationVideo(input: { assetId: string }, o: RequestOptions): Promise<Application>;

  requestUpload(input: {
    kind: MediaKind;
    filename: string;
    contentType: string;
    sizeBytes: number;
  }): Promise<UploadTicket>;
  completeUpload(assetId: string): Promise<MediaAsset>;
  getPlayback(assetId: string): Promise<MediaPlayback>;

  registerDevice(input: { token: string; platform: "ios" | "android" }): Promise<void>;
  unregisterDevice(token: string): Promise<void>;

  getClassroomSession(id: string, o: RequestOptions): Promise<ClassroomSession>;
  /** Mints a LiveKit token; only works from 10 minutes before the start. */
  joinClassroom(id: string, o: RequestOptions): Promise<ClassroomJoin>;
  addClassroomNote(input: { sessionId: string; text: string }, o: RequestOptions): Promise<ClassroomSession>;
  getSessionSummary(id: string, o: RequestOptions): Promise<SessionSummary>;
  submitReview(input: {
    sessionId: string;
    rating: number;
    highlights: string[];
    comment: string;
    showProfile: boolean;
  }): Promise<{ id: string }>;

  getQuiz(id: string, o: RequestOptions): Promise<Quiz>;
  submitQuizResult(input: { quizId: string; xp: number; hearts: number }): Promise<{ xp: number }>;

  getReportContext(source: ReportSource, o: RequestOptions): Promise<ReportContext>;
  submitReport(input: {
    source: ReportSource;
    reason: string;
    details: string;
    block: boolean;
  }): Promise<{ ref: string }>;
};

/* Teacher-authored content: course lesson videos and quiz clips. */
export type ContentLesson = {
  id: string;
  position: number;
  title: string;
  minutes: number;
  assetId: string | null;
};
export type ContentCourse = {
  id: string;
  title: string;
  description: string;
  level: string;
  minutes: number;
  published: boolean;
  /** A catalogue slug, or empty. */
  language: string;
  /** Learners who started it. Once > 0 it can be unpublished but not deleted. */
  enrolled: number;
  quizId: string | null;
  lessons: ContentLesson[];
};
export type ContentQuestion = {
  id: string;
  prompt: string;
  audioAssetId: string | null;
  /** Answer words in A, B, C... order. */
  options: string[];
  /** Key of the right answer, e.g. "A". */
  correct: string;
};

/* Authoring input. Text is written once and shown in both locales. */
export type CourseInput = { title: string; description?: string; level?: string; minutes?: number; language?: string };
export type CoursePatch = Partial<CourseInput> & { published?: boolean };
export type CourseLessonInput = { title: string; minutes?: number };
export type QuizQuestionInput = {
  prompt: string;
  instruction?: string;
  options: { word: string; tone?: string; meaning?: string }[];
  /** Index into `options`. */
  correct: number;
  explanation?: string;
  xp?: number;
};
export type ContentQuiz = { id: string; title: string; questions: ContentQuestion[] };
export type TeacherContent = { courses: ContentCourse[]; quizzes: ContentQuiz[] };
