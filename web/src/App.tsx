/* Every screen of the mobile app, at the same paths, plus the Pass shop
 * (prices and checkout live on the web only; the app never shows them). */

import { lazy, Suspense, useEffect } from "react";
import { Shell, type Area } from "./components/Shell";
import { Button, Empty } from "./components/ui";
import { useAuth } from "./lib/auth";
import { match, navigate, useLocation } from "./lib/router";
import { hasOnboarded } from "./lib/session";
import { useWebT } from "./lib/webStrings";

const screens = {
  signIn: lazy(() => import("./screens/SignIn")),
  onboarding: lazy(() => import("./screens/Onboarding")),
  discover: lazy(() => import("./screens/Discover")),
  lessons: lazy(() => import("./screens/Lessons")),
  messages: lazy(() => import("./screens/Messages")),
  profile: lazy(() => import("./screens/Profile")),
  teacher: lazy(() => import("./screens/TeacherPage")),
  book: lazy(() => import("./screens/Book")),
  lesson: lazy(() => import("./screens/LessonDetail")),
  chat: lazy(() => import("./screens/Chat")),
  course: lazy(() => import("./screens/Course")),
  groups: lazy(() => import("./screens/Groups")),
  quiz: lazy(() => import("./screens/Quiz")),
  classroom: lazy(() => import("./screens/Classroom")),
  review: lazy(() => import("./screens/Review")),
  report: lazy(() => import("./screens/Report")),
  account: lazy(() => import("./screens/settings/Account")),
  notifications: lazy(() => import("./screens/settings/Notifications")),
  timezone: lazy(() => import("./screens/settings/Timezone")),
  help: lazy(() => import("./screens/settings/Help")),
  apply: lazy(() => import("./screens/Apply")),
  schedule: lazy(() => import("./screens/teacher/Schedule")),
  roster: lazy(() => import("./screens/teacher/Roster")),
  earnings: lazy(() => import("./screens/teacher/Earnings")),
  me: lazy(() => import("./screens/teacher/Me")),
  student: lazy(() => import("./screens/teacher/Student")),
  content: lazy(() => import("./screens/teacher/Content")),
  library: lazy(() => import("./screens/teacher/Library")),
  packages: lazy(() => import("./pass/Packages")),
  checkout: lazy(() => import("./pass/Checkout")),
  paymentReturn: lazy(() => import("./pass/Return")),
};

type Key = keyof typeof screens;

/** area: which tabs the navigation shows. tab: a top-level tab screen.
 *  public: reachable signed out. bare: no navigation chrome at all. */
type Route = { pattern: string; screen: Key; area?: Area | "keep"; tab?: boolean; public?: boolean; bare?: boolean };

const ROUTES: Route[] = [
  { pattern: "/sign-in", screen: "signIn", public: true, bare: true },
  { pattern: "/onboarding", screen: "onboarding", bare: true },

  { pattern: "/discover", screen: "discover", area: "learner", tab: true },
  { pattern: "/lessons", screen: "lessons", area: "learner", tab: true },
  { pattern: "/messages", screen: "messages", area: "learner", tab: true },
  { pattern: "/profile", screen: "profile", area: "learner", tab: true },
  { pattern: "/teacher/:id", screen: "teacher", area: "learner" },
  // The invite link teachers share (Roster): their public profile.
  { pattern: "/t/:id", screen: "teacher", area: "learner" },
  { pattern: "/book/:id", screen: "book", area: "learner" },
  { pattern: "/lesson/:id", screen: "lesson", area: "learner" },
  { pattern: "/course/:id", screen: "course", area: "learner" },
  { pattern: "/groups", screen: "groups", area: "learner" },
  { pattern: "/quiz/:id", screen: "quiz", area: "learner" },
  { pattern: "/review/:id", screen: "review", area: "learner" },
  { pattern: "/apply", screen: "apply", area: "learner" },

  { pattern: "/chat/:id", screen: "chat", area: "keep" },
  { pattern: "/classroom/:id", screen: "classroom", bare: true },
  { pattern: "/report/:id", screen: "report", area: "keep" },
  { pattern: "/settings/account", screen: "account", area: "keep" },
  { pattern: "/settings/notifications", screen: "notifications", area: "keep" },
  { pattern: "/settings/timezone", screen: "timezone", area: "keep" },
  { pattern: "/settings/help", screen: "help", area: "keep", public: true },

  { pattern: "/schedule", screen: "schedule", area: "teacher", tab: true },
  { pattern: "/roster", screen: "roster", area: "teacher", tab: true },
  { pattern: "/earnings", screen: "earnings", area: "teacher", tab: true },
  { pattern: "/me", screen: "me", area: "teacher", tab: true },
  { pattern: "/student/:id", screen: "student", area: "teacher" },
  { pattern: "/teacher-content", screen: "content", area: "teacher" },
  { pattern: "/teacher-library", screen: "library", area: "teacher" },

  { pattern: "/pass", screen: "packages", area: "learner", public: true },
  { pattern: "/pass/:packageId", screen: "checkout", area: "learner" },
  { pattern: "/checkout/return", screen: "paymentReturn", area: "learner" },
];

/* Shared screens (chat, settings) keep the tabs of the space you came from. */
let lastArea: Area = "learner";

export function App() {
  const { status } = useAuth();
  const { path, query } = useLocation();
  const w = useWebT();

  // Old checkout links: /checkout/:id is now /pass/:id.
  const legacy = match("/checkout/:id", path);
  const found = legacy && legacy.id !== "return" ? null : ROUTES.map((r) => ({ r, params: match(r.pattern, path) })).find((x) => x.params);

  useEffect(() => {
    if (legacy && legacy.id !== "return") {
      navigate(`/pass/${legacy.id}`, { replace: true });
      return;
    }
    if (path === "/") {
      navigate(status === "signedIn" ? (hasOnboarded() ? "/discover" : "/onboarding") : "/sign-in", { replace: true });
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
        <main id="main" className="main">
          <Empty icon="search-off">{w("notFound")}</Empty>
          <div className="center">
            <Button label={w("home")} to="/" variant="tonal" />
          </div>
        </main>
      </div>
    );
  }
  if (status === "signedOut" && !found.r.public) return null;

  const { r, params } = found;
  const Screen = screens[r.screen];
  const page = (
    <Suspense
      fallback={
        <div className="center-state">
          <span className="spinner" aria-hidden="true" />
        </div>
      }
    >
      <Screen params={params!} query={query} />
    </Suspense>
  );

  if (r.bare || (r.public && status === "signedOut")) {
    return (
      <div className="app">
        <main id="main" className="main">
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
