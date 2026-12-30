/* Every screen of the mobile app, at the same paths, plus the Pass shop
 * (prices and checkout live on the web only; the app never shows them). */

import { Component, lazy, Suspense, useEffect, useRef } from "react";
import { PublicBar, Shell, type Area } from "./components/Shell";
import { Skeleton } from "./components/Skeleton";
import { Button, Empty, Icon } from "./components/ui";
import { useAuth } from "./lib/auth";
import { useI18n } from "./lib/i18n";
import { match, navigate, useLocation } from "./lib/router";
import { homePath, lastSpace } from "./lib/home";
import { useWebT } from "./lib/webStrings";

const screens = {
  signIn: lazy(() => import("./screens/SignIn")),
  signUp: lazy(() => import("./screens/SignIn")),
  forgotPassword: lazy(() => import("./screens/ForgotPassword")),
  resetPassword: lazy(() => import("./screens/ResetPassword")),
  onboarding: lazy(() => import("./screens/Onboarding")),
  discover: lazy(() => import("./screens/Discover")),
  lessons: lazy(() => import("./screens/Lessons")),
  messages: lazy(() => import("./screens/Messages")),
  profile: lazy(() => import("./screens/Profile")),
  teacher: lazy(() => import("./screens/TeacherPage")),
  book: lazy(() => import("./screens/Book")),
  lesson: lazy(() => import("./screens/LessonDetail")),
  chat: lazy(() => import("./screens/Chat")),
  courses: lazy(() => import("./screens/Courses")),
  course: lazy(() => import("./screens/Course")),
  groups: lazy(() => import("./screens/Groups")),
  group: lazy(() => import("./screens/Group")),
  groupNew: lazy(() => import("./screens/teacher/GroupNew")),
  quiz: lazy(() => import("./screens/Quiz")),
  classroom: lazy(() => import("./screens/Classroom")),
  review: lazy(() => import("./screens/Review")),
  report: lazy(() => import("./screens/Report")),
  account: lazy(() => import("./screens/settings/Account")),
  inbox: lazy(() => import("./screens/Notifications")),
  notifications: lazy(() => import("./screens/settings/Notifications")),
  blocked: lazy(() => import("./screens/settings/Blocked")),
  timezone: lazy(() => import("./screens/settings/Timezone")),
  help: lazy(() => import("./screens/settings/Help")),
  apply: lazy(() => import("./screens/Apply")),
  schedule: lazy(() => import("./screens/teacher/Schedule")),
  roster: lazy(() => import("./screens/teacher/Roster")),
  earnings: lazy(() => import("./screens/teacher/Earnings")),
  me: lazy(() => import("./screens/teacher/Me")),
  meEdit: lazy(() => import("./screens/teacher/MeEdit")),
  contentCourse: lazy(() => import("./screens/teacher/ContentCourse")),
  student: lazy(() => import("./screens/teacher/Student")),
  content: lazy(() => import("./screens/teacher/Content")),
  library: lazy(() => import("./screens/teacher/Library")),
  packages: lazy(() => import("./pass/Packages")),
  purchases: lazy(() => import("./pass/History")),
  checkout: lazy(() => import("./pass/Checkout")),
  paymentReturn: lazy(() => import("./pass/Return")),
};

type Key = keyof typeof screens;

/** area: which tabs the navigation shows. tab: a top-level tab screen.
 *  public: reachable signed out. bare: no navigation chrome at all. */
type Route = { pattern: string; screen: Key; area?: Area | "keep"; tab?: boolean; public?: boolean; bare?: boolean };

const ROUTES: Route[] = [
  { pattern: "/sign-in", screen: "signIn", public: true, bare: true },
  { pattern: "/sign-up", screen: "signUp", public: true, bare: true },
  { pattern: "/forgot-password", screen: "forgotPassword", public: true, bare: true },
  { pattern: "/reset-password", screen: "resetPassword", public: true, bare: true },
  { pattern: "/onboarding", screen: "onboarding", bare: true },

  { pattern: "/discover", screen: "discover", area: "learner", tab: true },
  { pattern: "/lessons", screen: "lessons", area: "learner", tab: true },
  { pattern: "/messages", screen: "messages", area: "keep", tab: true },
  { pattern: "/profile", screen: "profile", area: "learner", tab: true },
  { pattern: "/teacher/:id", screen: "teacher", area: "learner", public: true },
  // The invite link teachers share (Roster): their public profile.
  { pattern: "/t/:id", screen: "teacher", area: "learner", public: true },
  { pattern: "/book/:id", screen: "book", area: "learner" },
  { pattern: "/lesson/:id", screen: "lesson", area: "learner" },
  { pattern: "/courses", screen: "courses", area: "learner" },
  { pattern: "/course/:id", screen: "course", area: "learner" },
  { pattern: "/groups", screen: "groups", area: "learner" },
  { pattern: "/groups/new", screen: "groupNew", area: "teacher" },
  { pattern: "/groups/:id", screen: "group", area: "keep" },
  { pattern: "/quiz/:id", screen: "quiz", area: "learner" },
  { pattern: "/review/:id", screen: "review", area: "learner" },
  { pattern: "/apply", screen: "apply", area: "learner" },

  { pattern: "/chat/:id", screen: "chat", area: "keep" },
  { pattern: "/classroom/:id", screen: "classroom", bare: true },
  { pattern: "/notifications", screen: "inbox", area: "keep" },
  { pattern: "/report/:id", screen: "report", area: "keep" },
  { pattern: "/report/chat/:thread", screen: "report", area: "keep" },
  { pattern: "/settings/blocked", screen: "blocked", area: "keep" },
  { pattern: "/settings/account", screen: "account", area: "keep" },
  { pattern: "/settings/notifications", screen: "notifications", area: "keep" },
  { pattern: "/settings/timezone", screen: "timezone", area: "keep" },
  { pattern: "/settings/help", screen: "help", area: "keep", public: true },

  { pattern: "/schedule", screen: "schedule", area: "teacher", tab: true },
  { pattern: "/roster", screen: "roster", area: "teacher", tab: true },
  { pattern: "/earnings", screen: "earnings", area: "teacher", tab: true },
  { pattern: "/me", screen: "me", area: "teacher", tab: true },
  { pattern: "/me/edit", screen: "meEdit", area: "teacher" },
  { pattern: "/student/:id", screen: "student", area: "teacher" },
  { pattern: "/teacher-content", screen: "content", area: "teacher" },
  { pattern: "/teacher-content/:id", screen: "contentCourse", area: "teacher" },
  { pattern: "/teacher-library", screen: "library", area: "teacher" },

  { pattern: "/pass", screen: "packages", area: "learner", public: true },
  { pattern: "/pass/history", screen: "purchases", area: "learner" },
  { pattern: "/pass/:packageId", screen: "checkout", area: "learner" },
  { pattern: "/checkout/return", screen: "paymentReturn", area: "learner" },
];

/** What the browser tab says. Pages about one record use their section. */
function usePageTitle(screen: Key | undefined): string {
  const { t } = useI18n();
  const w = useWebT();
  switch (screen) {
    case undefined:
      return w("notFound").replace(/\.$/, "");
    case "signIn":
      return t("auth", "submit");
    case "signUp":
      return t("auth", "signUpTitle");
    case "forgotPassword":
      return t("auth", "forgotTitle");
    case "resetPassword":
      return t("auth", "resetCta");
    case "inbox":
      return t("notifications", "title");
    case "blocked":
      return t("blocked", "title");
    case "onboarding":
      return t("onboarding", "title");
    case "discover":
      return t("tabs", "discover");
    case "lessons":
      return t("lessons", "title");
    case "lesson":
      return t("lessonDetail", "title");
    case "course":
    case "courses":
    case "quiz":
      return t("lessons", "coursesTitle");
    case "messages":
    case "chat":
      return t("messages", "title");
    case "profile":
      return t("profile", "title");
    case "teacher":
      return w("teacherTag");
    case "book":
      return t("booking", "title");
    case "groupNew":
      return t("groups", "newTitle");
    case "groups":
    case "group":
      return t("groups", "title");
    case "classroom":
      return t("classroom", "title");
    case "review":
      return t("review", "title");
    case "report":
      return t("report", "title");
    case "account":
      return t("settings", "accountTitle");
    case "notifications":
      return t("settings", "notificationsTitle");
    case "timezone":
      return t("settings", "timezoneTitle");
    case "help":
      return t("settings", "helpTitle");
    case "apply":
      return t("apply", "title");
    case "schedule":
      return t("tabs", "planning");
    case "roster":
    case "student":
      return t("tabs", "learners");
    case "earnings":
      return t("tabs", "revenue");
    case "me":
      return t("teacherProfile", "header");
    case "meEdit":
      return t("teacherEdit", "title");
    case "content":
    case "contentCourse":
      return t("teacherContent", "title");
    case "library":
      return t("teacherLibrary", "title");
    case "packages":
    case "checkout":
    case "paymentReturn":
      return w("buyCredits");
    case "purchases":
      return w("purchases");
  }
}

/** A crash in one page leaves the rest of the site usable. Reloading also
 *  picks up the new files when a page's code was replaced by a release. */
class PageBoundary extends Component<{ children: React.ReactNode; fallback: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/* Shared screens (chat, settings) keep the tabs of the space you came from. */
let lastArea: Area = lastSpace() ?? "learner";

export function App() {
  const { status } = useAuth();
  const { path, query } = useLocation();
  const w = useWebT();
  const { t } = useI18n();

  // Old checkout links: /checkout/:id is now /pass/:id.
  const legacy = match("/checkout/:id", path);
  const found = legacy && legacy.id !== "return" ? null : ROUTES.map((r) => ({ r, params: match(r.pattern, path) })).find((x) => x.params);

  const title = usePageTitle(found?.r.screen);
  useEffect(() => {
    document.title = `${title} · Nexly`;
  }, [title]);

  // A new page starts at its top for the keyboard and screen readers too.
  const shown = useRef(path);
  useEffect(() => {
    if (shown.current === path) return;
    shown.current = path;
    document.getElementById("main")?.focus({ preventScroll: true });
  }, [path]);

  useEffect(() => {
    if (legacy && legacy.id !== "return") {
      navigate(`/pass/${legacy.id}`, { replace: true });
      return;
    }
    if (path === "/") {
      if (status === "signedIn") void homePath().then((to) => navigate(to, { replace: true }));
      else navigate("/sign-in", { replace: true });
      return;
    }
    if (!found) return;
    // Signed out: everything but the public pages goes through sign-in and back.
    if (status === "signedOut" && !found.r.public) {
      navigate(`/sign-in?next=${encodeURIComponent(path + location.search)}`, { replace: true });
    }
  }, [path, status, found, legacy]);

  if (path === "/" || (legacy && legacy.id !== "return")) return null;
  if (!found) {
    return (
      <div className="app">
        <main id="main" tabIndex={-1} className="main">
          <Empty icon="search-off">{w("notFound")}</Empty>
          <div className="center">
            <Button label={w("home")} to="/" variant="link" />
          </div>
        </main>
      </div>
    );
  }
  if (status === "signedOut" && !found.r.public) return null;

  const { r, params } = found;
  const Screen = screens[r.screen];
  const page = (
    <PageBoundary
      key={path}
      fallback={
        <div className="center-state" role="alert">
          <Icon name="error-outline" size={30} />
          <p className="t-body">{w("crashed")}</p>
          <Button variant="link" label={t("common", "retry")} onClick={() => location.reload()} />
        </div>
      }
    >
    <Suspense
      fallback={
        <div className="screen">
          <Skeleton page />
        </div>
      }
    >
      <Screen params={params!} query={query} />
    </Suspense>
    </PageBoundary>
  );

  if (r.bare || (r.public && status === "signedOut")) {
    return (
      <div className="app">
        {r.bare ? null : <PublicBar />}
        <main id="main" tabIndex={-1} className="main">
          {page}
        </main>
      </div>
    );
  }

  const area: Area = r.area === "keep" || !r.area ? lastArea : r.area;
  lastArea = area;
  return (
    <Shell area={area} path={path} tabScreen={Boolean(r.tab)}>
      {page}
    </Shell>
  );
}
