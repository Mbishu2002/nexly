# TODO

Everything outstanding, grouped by what it blocks. Phase references are to
`design/stitch/_ARCHITECTURE_PLAN.md` §9.

Status key: **[blocker]** stops launch · **[next]** ready to pick up ·
**[blocked]** waiting on a decision · **[later]** Phase 2+

---

## 1. Blocks launch

### [blocker] Admin dashboard
Reports, blocks and moderation flags are all modelled and populated — nothing
renders them. App Review expects a moderation queue with a stated response
time (§8 says 24h), not just a report button, so this gates iOS submission.

Needs: queue view over `Report` + `ModerationFlag`, actioned/dismissed
transitions, user suspend (`User.is_suspended` already exists), and an audit
trail of who actioned what.

Done: `admin/` (queue, users, applications, payouts, payments, audit trail,
every detail page) on `/v1/admin` (`routes/admin.py`, `AdminAction` audit
table, migration `f2b7c4d9a1e3`), signed in with an `is_admin` account.
Still to do: host it on its own subdomain; server-side pagination once a
list passes its cap; a way to grant `is_admin` other than the database.

### [blocker] Web front end: finish and host it
`web/` (Vite + React) has the minimum: packages with prices, email
sign-in/sign-up, Fapshi checkout, and the return page that polls
`GET /v1/web/payments/{id}` (see `web/README.md`). Checked in a browser
against a seeded Postgres on 2026-11-30; a real Fapshi sandbox payment has
not been run yet. Still needed:

- [ ] A Fapshi sandbox purchase end to end (needs `FAPSHI_API_*` and a public
      webhook URL)
- [ ] Hosting with an SPA fallback, `WEB_BASE_URL` and `CORS_ORIGINS` set to it
- [ ] Google/Apple sign-in on the web: those app accounts have no password,
      so today they cannot buy a Pass
- [ ] Teacher and course landing pages with SSR, for indexing

### [blocker] Run the app once on a device
Every native package is installed at its SDK 57 version (2026-11-29) and
`npx tsc --noEmit` is clean. Nothing has run on a device yet:

```bash
cd frontend
npx expo prebuild --clean
npx expo run:ios              # or run:android, or an EAS dev build
```

Expo Go cannot load LiveKit; use a development build.

- [ ] Walk every screen on a device against the seeded backend
- [ ] Test a real call between two devices through the local LiveKit
- [ ] Record a quiz clip and upload a course video from "My content"

### [blocker] Update §6 of the architecture plan
Decided 2026-11-29: accounts can be created in the app (email sign-up, and
Google/Apple on first sign-in), not only on the website. The app has account
deletion in Settings → Account, which App Store rule 5.1.1(v) requires once an
app creates accounts. `_ARCHITECTURE_PLAN.md` §6 still says "website only".

### [blocker] iOS push: install Firebase and add the project files
The backend side is done: every FCM message carries an APNs block. On the
app side, `lib/push.ts` registers Android's native token (already an FCM
token) and skips iOS until Firebase is in. Deferred on 2026-11-29: the
install kept dying on network resets (it pulls the whole Firebase JS SDK).

On a stable connection:

1. `cd frontend && npm install @react-native-firebase/app@27.2.0 @react-native-firebase/messaging@27.2.0`
2. Restore the Firebase lines in `firebaseToken()` in `lib/push.ts` (they
   are in its comment).
3. In `app.json`: add the plugins `@react-native-firebase/app` and
   `@react-native-firebase/messaging`, and set `ios.googleServicesFile:
   "./GoogleService-Info.plist"` and `android.googleServicesFile:
   "./google-services.json"`. `expo-build-properties` with
   `useFrameworks: "static"` is already there.
4. Create a Firebase project with the iOS and Android apps (`com.nexly.app`)
   and put both files in `frontend/`.
5. Create an APNs auth key (.p8) in the Apple Developer portal and upload it
   under Firebase -> Project settings -> Cloud Messaging.
6. Backend `.env`: `FCM_PROJECT_ID`, `FCM_CREDENTIALS_FILE`.
7. Test on a real iPhone: simulators get no APNs token.

### [blocker] Landing site: decisions before it goes public
`landing/` (Astro, static) has the home page, one page per language, teach,
help, privacy and account deletion, in French and English. The help, privacy
and deletion pages are the App Store support and privacy URLs and Google
Play's account-deletion URL. Before publishing:

- [x] Deletion now erases personal fields (`app/services/account_deletion.py`),
      matching the app text; the delete and privacy pages say the same.
      Messages stay, under "Deleted account". Decide whether they should be
      erased too.
- [ ] Decide a retention period for closed accounts, then state it on
      `/confidentialite` and `/supprimer-mon-compte`.
- [ ] Policy choices written into the privacy page that need sign-off:
      18+ only, 30-day answer to data requests, notice before policy changes.
- [ ] Legal review of the privacy page (Cameroon law 2024-017 on personal
      data; GDPR for learners in Europe).
- [ ] `hello@nexly.app` is the contact everywhere (`landing/src/i18n/index.ts`):
      create the mailbox, or change it.
- [ ] Store badges say "coming soon"; link them once the apps are live.
- [ ] Astro is pinned to 5.18.2 because Astro 7 needs Node ≥ 22.23 (this
      machine has 22.19). Upgrade Node, then Astro.

### [blocker] Deploy
Nothing is deployed. Target: one OVH VPS running `docker-compose.yml` (API,
worker, Postgres, Redis, LiveKit). See "Hosting on one VPS" in README.md.

- [ ] Public callback URL for the Fapshi webhook — it cannot work from
      localhost
- [ ] `FAPSHI_WEBHOOK_SECRET` set; the handler refuses to run unauthenticated
      outside `env=local`
- [ ] LiveKit: replace the dev key in `livekit.dev.yaml`, set
      `LIVEKIT_NODE_IP`, open UDP 50000–50100, TLS (`wss://`) in front of 7880
- [ ] Object storage bucket (OVH, MinIO or R2) + `S3_ENDPOINT_URL`
- [ ] Nightly `pg_dump` to object storage, on top of OVH's VPS backup
- [ ] Run `alembic upgrade head` on deploy

---

## 2. Ready to build

### [next] Frontend: live messaging
The WebSocket server is done and tested; the app has no client.

- [ ] Connect to `/v1/ws/threads/{id}?token=<jwt>` from `app/chat/[id].tsx`
- [ ] Render `typing` and `read` frames
- [ ] Reconnect with backoff; fall back to REST polling while disconnected
- [ ] Handle the 4401/4403/4404 close codes distinctly

### [next] Frontend: push deep links
Registration and sign-out unregistration are done (`lib/push.ts`). Still to
do: open the right screen from a `{type: "message"|"lesson"}` payload.

### [next] Content authoring: what is left
Teachers create courses, lessons and quizzes, publish them, and record video
and quiz clips from Teacher → Me → My content (`routes/content.py`,
`app/teacher-content.tsx`). Still missing: reordering lessons, editing a
question after saving it, a cover image, and files on the seed lessons.
Authored text is stored in both locales as written; there is no translation.

### [next] Material library: what is left
The schedule's "phonetics sheets" row opens `app/teacher-library.tsx`
(`GET /v1/me/teacher/materials`), and a learner's file can attach from it.
There is no way to remove a file from the library yet.

### [next] Gaps found in the 2026-11-30 review
- [ ] Payout accounts: the backend can add, remove and set a default
      (`/me/teacher/payout-accounts`), but the app cannot. "Add" on Earnings
      is plain text, and withdrawals use `accounts[0]`, not `isDefault`.
      `PayoutAccount` in `types.ts` lacks `isDefault`, `availableFrom`,
      `needsReAdd`
- [ ] Password reset and change, and email verification (no routes)
- [ ] Learner cancellation: the policy text promises free cancellation up to
      4 h before, but there is no route or refund
- [ ] Reschedule only sets the lesson back to `pending`; nobody can pick a new
      time
- [ ] Teachers cannot edit their profile (bio, languages, photo)
- [ ] Teacher applications cannot set languages or upload ID documents, and
      nothing approves them (needs the admin dashboard)
- [ ] Made-up marketing numbers in the app copy ("+1 420 apprenants",
      "Plus de 240 mentors") in `lib/i18n/strings.ts`
- [ ] `python -m app.db.seed` fails on an older dev database: a
      `course_progress` row `cp-1` from an earlier seed clashes with
      `cp-douala-foundations`. Delete the old row, or recreate the database

### [next] CI
No automation. Run `pytest` (both SQLite and Postgres), `tsc --noEmit`, and
`ruff` on every push.

### [next] Rebuild the Android project
`android/` was generated before the monorepo move, so its baked absolute paths
are stale. Run `npx expo prebuild --platform android --clean` in `frontend/`,
then rebuild. Also set `ANDROID_HOME` permanently so `local.properties` stops
being needed:

```powershell
setx ANDROID_HOME "$env:LOCALAPPDATA\Android\Sdk"
```

### [next] Visual verification
Only Discover, Lessons, Messages, chat and lesson-details have ever been seen
rendering, and that was on mock data. Nothing since the price removal or the
`sendMessage` contract change has been looked at on a device.

---

## 3. Waiting on a decision

### Video transcoding: built
Self-managed ffmpeg (`app/services/transcode.py`, run by `transcode_media`
in the worker). The §10 cost comparison against Cloudflare Stream or Mux is
still worth doing at real volume.

### Teacher payout disbursement: built on Fapshi
`disburse_payout`, `reconcile_payouts` and the Friday `run_payout_batch` send
money through Fapshi's payout service (`app/services/payouts.py`). Still
needs: hold-back rules for disputed sessions beyond the current
`PAYOUT_HOLD_HOURS` window.

### [blocked] Mobile money provider choice
§10: Fapshi, Campay and MoMo differ on fees, disbursement availability and
reliability. Only Fapshi is integrated. Worth a side-by-side test before
committing to one as primary.

### [blocked] Apple external-purchase guidelines
§6 says to reconfirm close to submission, since enforcement of what counts as
"directing a user to an external purchase" has shifted. The app currently
shows no price anywhere and the contract tests keep it that way.

---

## 4. Phase 2

- [later] Quizzes beyond multiple-choice listening questions: more question
  types, spaced repetition
- [later] Hosted moderation classifier. The built-in heuristic is a narrow
  floor: off-platform payment steering, contact swapping, a few slurs. Set
  `MODERATION_API_URL` to layer a real classifier over it
- [later] Group sessions beyond the cap of 6, and their pricing model (§10)
- [later] Certificates and accreditation — explicitly out of MVP scope
- [later] PostHog dashboards. Server-side capture works; no funnels defined
- [later] Meilisearch, if Postgres full-text search stops scaling

---

## 5. Known debt

- **`frontend/lib/api/types.ts` and `backend/app/schemas.py` are kept in step
  by hand.** `test_contract_coverage.py` catches a missing *route*; it does
  not catch a mismatched *field*. A shape mismatch is a runtime bug no
  compiler sees. Generating the TS types from the OpenAPI schema would close
  this properly.
- **Rate limits are a first pass** (`app/core/ratelimit.py`). Per-IP limits
  are generous because Cameroonian carriers put many users behind one IP
  (CGNAT); per-account limits do the real work. Tune them against real
  traffic. Behind a reverse proxy, uvicorn needs `--forwarded-allow-ips`, or
  every caller shares the proxy's budget.
- **No structured logging or error tracking** (Sentry or equivalent).
- Starlette warns that `TestClient` with `httpx` is deprecated in favour of
  `httpx2`.
- **International languages** (French, English, German) are in
  `catalog.LANGUAGES` with seeded teachers, matching the landing site. When
  more are added, update both, plus `landing/src/data/languages.ts`. Bassa
  still has no seeded teacher.
- A teacher's id is a slug of their name (`henriette-mbassi`), so it survives
  account deletion. Moving to opaque ids would need a migration across every
  foreign key.
