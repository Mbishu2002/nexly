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

### [blocker] Web front end (Vite + React)
Checkout has to live on the web — that is the whole reason the app shows no
prices (§6). Until it exists there is no way to buy a Pass, so the app has
nothing to spend.

Minimum: sign-up/sign-in, package selection, Fapshi checkout against
`POST /v1/web/checkout`, and a post-payment landing page. Teacher and course
landing pages need SSR for indexing; the authenticated app does not.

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

- [ ] **Deletion copy in the app is wrong.** Settings → Account says name,
      email, preferences and favourites are erased, but `DELETE /v1/me` is a
      soft delete that keeps them. Either scrub personal fields on delete
      (keep the row, blank name/email/phone, delete messages/favourites) or
      change the app text. The site already describes the soft delete.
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

### [next] Content for the new players
Teachers now record quiz clips and upload course lesson videos from
Teacher → Me → My content (`app/teacher-content.tsx`). Still missing:
creating courses, lessons and quizzes in the app (they come from the seed or
an admin), and files on the seed lessons.

### [next] Schedule "phonetics sheets" row
Still a dead row on the teacher schedule. Lesson materials are now attached
per lesson from the learner file; a shared library would need its own model.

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

### [blocked] Video transcoding
`transcode_media` is the seam and handles audio; the encoder is not written.
Blocked on the open decision in §10: self-managed ffmpeg versus Cloudflare
Stream versus Mux. Needs a cost comparison at expected volume before either
path is worth building.

### [blocked] Teacher payout disbursement
`run_payout_batch` reports what is owed and moves nothing, because §10 has not
settled which of Fapshi, Campay or MoMo exposes a disbursement API. Until
then, payouts are an admin action.

Also needs: hold-back rules for disputed sessions beyond the current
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

- [later] Course authoring: the player, enrolment and progress work, but
  teachers have no way to upload lessons from the app, and the seed courses
  have no videos
- [later] Quizzes beyond the seeded tone drill — authoring, more question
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
- **No rate limiting** on auth, messaging or report submission.
- **No structured logging or error tracking** (Sentry or equivalent).
- Starlette warns that `TestClient` with `httpx` is deprecated in favour of
  `httpx2`.

- **International languages in the app.** The landing site lists French, English and German for study abroad and exam prep (DELF/DALF/TCF, IELTS/TOEFL/Cambridge, Goethe/TestDaF), and more international languages will follow, but `backend/app/catalog.py` LANGUAGES (and `frontend/lib/api/fixtures.ts`) still list only the five Cameroonian languages. Add them there, with teachers, before launch, or the site promises lessons the app cannot book.
