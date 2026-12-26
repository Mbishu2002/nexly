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
  sampleIcon: IconName;
  languages: string[];
  credential: string;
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
};

export type NotificationPrefs = { messages: boolean; reminders: boolean; marketing: boolean };

export type AccountSettings = {
  name: string;
  email: string;
  timezone: string;
  locale: Locale;
  /** Signs in through Google/Apple and has no password. */
  oauth: boolean;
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
  time: string;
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
};

export type Student = {
  name: string;
  level: string;
  streak: number;
  minutesLearned: number;
  lessonsTaken: number;
  languages: string[];
  passCredits: number;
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
};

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
};

export type WeekDay = { day: string; date: string; today: boolean };

export type RosterStatus = "active" | "pending" | "new" | "inactive";

export type Learner = {
  id: string;
  name: string;
  flag: string;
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
};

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

export type Application = {
  steps: ApplicationStep[];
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
  docs: { id: string; icon: IconName; title: string; hint: string; verified: boolean }[];
  languages: { name: string; level: string }[];
  basins: string[];
};

/* ---------- Live session ---------- */

export type VocabItem = { word: string; gloss: string };

export type SessionNote = { from: "teacher" | "me"; author: string; text: string };

export type ClassroomSession = {
  id: string;
  teacher: string;
  student: string;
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

export type Protection = {
  id: string;
  icon: IconName;
  label: string;
  detail: string;
  defaultOn: boolean;
};

export type ReportContext = {
  promise: { headline: string; body: string; sla: string; compliance: string };
  target: {
    kind: string;
    person: string;
    role: string;
    subject: string;
    ref: string;
    when: string;
    rtcRoom: string;
  };
  reasons: ReportReason[];
  protections: Protection[];
  minDetailChars: number;
  attachment: { name: string; size: string };
};

/* ---------- Media ---------- */

export type MediaKind =
  | "lesson_intro"
  | "course_lesson"
  | "homework_audio"
  | "report_evidence"
  | "message_attachment"
  | "lesson_material"
  | "quiz_audio";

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
  signInWithGoogle(input: { idToken: string }, o: RequestOptions): Promise<AuthToken>;
  /** Apple sends the display name only on first authorisation, so forward it. */
  signInWithApple(input: { idToken: string; name?: string }, o: RequestOptions): Promise<AuthToken>;

  getSettings(o: RequestOptions): Promise<AccountSettings>;
  updateSettings(input: AccountSettingsUpdate, o: RequestOptions): Promise<AccountSettings>;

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
  joinGroupSession(id: string): Promise<{ id: string; seatsLeft: number }>;
  leaveGroupSession(id: string): Promise<{ id: string; seatsLeft: number }>;
  listUpcomingLessons(o: RequestOptions): Promise<Lesson[]>;
  getLesson(id: string, o: RequestOptions): Promise<LessonDetail | null>;
  listPastLessons(o: RequestOptions): Promise<Lesson[]>;
  /** `refunded`: whether the Pass credit came back (free until 4 h before). */
  cancelLesson(lessonId: string): Promise<{ refunded: boolean }>;
  moveLesson(input: { lessonId: string; date: string; slot: string; tz: string }): Promise<{ id: string }>;
  listThreads(o: RequestOptions): Promise<Thread[]>;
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
  getWeek(o: RequestOptions): Promise<WeekDay[]>;
  /** `date` is ISO (YYYY-MM-DD); empty means today in the teacher's zone. */
  listSlots(date: string, o: RequestOptions): Promise<Slot[]>;
  /** Opens slots on one day; `times` are HH:MM in the teacher's zone. */
  addSlots(input: { day: string; times: string[] }, o: RequestOptions): Promise<Slot[]>;
  blockSlot(id: string, o: RequestOptions): Promise<Slot[]>;
  updateTeacherSettings(input: { autoAccept: boolean }): Promise<{ autoAccept: boolean }>;
  /** Both return the slots of the lesson's day. */
  acceptLesson(lessonId: string, o: RequestOptions): Promise<Slot[]>;
  declineLesson(lessonId: string, o: RequestOptions): Promise<Slot[]>;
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
  deleteCourseLesson(lessonId: string, o: RequestOptions): Promise<TeacherContent>;
  createQuiz(input: { courseId: string; title: string }, o: RequestOptions): Promise<TeacherContent>;
  deleteQuiz(quizId: string, o: RequestOptions): Promise<TeacherContent>;
  addQuizQuestion(
    input: { quizId: string; question: QuizQuestionInput },
    o: RequestOptions,
  ): Promise<TeacherContent>;
  deleteQuizQuestion(input: { quizId: string; questionId: string }, o: RequestOptions): Promise<TeacherContent>;
  /** A short-lived link to this month's PDF statement, openable in a browser. */
  getStatementLink(): Promise<{ url: string; expiresIn: number }>;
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

  getReportContext(sessionId: string, o: RequestOptions): Promise<ReportContext>;
  submitReport(input: {
    sessionId: string;
    reason: string;
    details: string;
    protections: string[];
    attachment: boolean;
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
export type CourseInput = { title: string; description?: string; level?: string; minutes?: number };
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
