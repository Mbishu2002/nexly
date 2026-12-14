# Nexly web

The whole Nexly app in the browser: every learner and teacher screen of the
mobile app, plus the Pass shop. It is also the only place money comes in:
the mobile apps show no prices and no checkout (see the root README), and
the Pass pages live only here.

Vite + React 19 + TypeScript. No router or state library: a small router in
`src/lib/router.tsx` and the app's own `useQuery`/`useMutation` hooks.

## One source with the app

The web imports the mobile app's pure-TypeScript modules directly, so data
and copy cannot drift:

| Alias | Points at | What |
|---|---|---|
| `@shared/api/httpAdapter` | `frontend/lib/api/httpAdapter.ts` | The API client |
| `@shared/api/types` | `frontend/lib/api/types.ts` | Wire types and `NexlyApi` |
| `@shared/i18n/strings` | `frontend/lib/i18n/strings.ts` | All screen copy, fr and en |

Two shims let those files run here: `@/lib/auth/session` resolves to
`src/lib/session.ts` (the token in `localStorage`), and `@/components/ui`
to `src/lib/iconName.ts`. Copy that exists only on the web is in
`src/lib/webStrings.ts` and `src/pass/strings.ts`.

## Layout

```
src/
  App.tsx          route table, auth guard, chrome per route
  components/      UI kit (ui.tsx), Shell (navigation), players, LiveKit stage
  lib/             session, auth, api, i18n, router, hooks, file uploads
  screens/         learner screens, settings/, teacher/
  pass/            Pass shop: packages, checkout, payment return
  styles.css       the app's M3 tokens as CSS variables, all components
```

Responsive at one breakpoint (900px, `WIDE` in `src/lib/hooks.ts`):

- **Below 900px:** the phone layout, a single column with the tab bar at
  the bottom.
- **900px and up:** a top bar, with the avatar and menu as one button at the
  top right. Its dropdown holds the tabs, Buy credits, the switch between
  the learner and teacher spaces, Settings, Help and Sign out. Pages use two
  columns (main and a sticky aside) and card grids.

## Routes

| Area | Paths |
|---|---|
| Public | `/sign-in?next=`, `/pass`, `/settings/help` |
| Learner tabs | `/discover`, `/lessons`, `/messages`, `/profile` |
| Learner | `/onboarding`, `/teacher/:id`, `/t/:id` (invite link), `/book/:id`, `/lesson/:id`, `/course/:id`, `/groups`, `/quiz/:id`, `/review/:id`, `/apply` |
| Shared | `/chat/:id`, `/report/:id`, `/settings/account`, `/settings/notifications`, `/settings/timezone`, `/classroom/:id` (LiveKit, full screen) |
| Teacher tabs | `/schedule`, `/roster`, `/earnings`, `/me` |
| Teacher | `/student/:id`, `/teacher-content` (course and quiz authoring, in-browser recording), `/teacher-library?lessonId=` |
| Pass | `/pass/:packageId` (Mobile Money number, then a redirect to Fapshi), `/checkout/return?payment=` (polls until the payment settles) |

Old `/checkout/:packageId` links redirect to `/pass/:packageId`.

## Run

```bash
cp .env.example .env      # VITE_API_URL=http://localhost:8000
npm install
npm run dev               # http://localhost:5173
```

The backend must allow the origin (`CORS_ORIGINS`) and know where to send
payers back (`WEB_BASE_URL`, default `http://localhost:5173`). Seed it with
`python -m app.db.seed` for the dev accounts.

## Build and host

`npm run build` type-checks and writes static files to `dist/`. Any static
host works, with one rule: serve `index.html` for every path (an SPA
fallback), or deep links and `/checkout/return` are 404s.

| Variable | Default | |
|---|---|---|
| `VITE_API_URL` | `http://localhost:8000` | The API |
| `VITE_SUPPORT_EMAIL` | | Shown on the Help page |

### Cloudflare

`wrangler.jsonc` deploys `dist/` as a Worker with static assets (Worker
`nexly-web`; the name must match the one in the Cloudflare dashboard).
Unknown paths get `index.html` (`not_found_handling: single-page-application`),
which is the SPA fallback above.

```bash
npx wrangler login        # once
VITE_API_URL=https://api.your-domain npm run deploy   # builds, then uploads
npx wrangler deploy --dry-run                          # build and check, no upload
```

`VITE_*` values are baked in at build time. With Cloudflare's Git builds, set
them as **build** variables (not runtime variables) and use `web` as the root
directory. The build also reads `../frontend/lib`, so the whole repository
must be checked out, which Git builds do. Add the site's origin to the
backend's `CORS_ORIGINS`, and set the backend's `WEB_BASE_URL` to it so
Fapshi returns payers here.

Screens are code-split. The classroom chunk is the largest, about 670 kB
because of LiveKit, and it loads only when a classroom is opened.

## How credits arrive

The Fapshi webhook and the return page's polling both settle a payment.
Whichever lands first grants the credits, and only once
(`apply_status` in `backend/app/api/v1/routes/payments.py`). If the payer
closes the tab, the webhook still credits them.

## Not done yet

- Sign in with Google or Apple. Accounts created that way in the app have no
  password, so they cannot sign in here yet. Needs a web OAuth client and
  the backend to accept its audience.
- Password reset. The backend has no route for it yet.
- Server-rendered teacher and course pages for search engines.
