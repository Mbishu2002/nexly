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

### [blocker] Install the app's native packages and run it once
The app is wired to the backend end to end: no mock data, sign-in, the
LiveKit classroom, uploads and push registration. None of it has run yet,
because these packages are declared in `package.json` but not installed:

```bash
cd frontend
npm install
npx expo install --fix        # pins each to the SDK 57 version
npx expo prebuild --clean
```

`@livekit/react-native`, `@livekit/react-native-webrtc`,
`@livekit/react-native-expo-plugin`, `@config-plugins/react-native-webrtc`,
`livekit-client`, `expo-notifications`, `expo-video`, `expo-image-picker`,
`expo-apple-authentication`, `expo-auth-session`, `expo-web-browser`,
`expo-crypto`, `expo-audio`, `expo-document-picker`. The LiveKit version ranges were written without registry
access, so let `expo install --fix` correct them.

- [ ] `npx tsc --noEmit`: the only errors today are these missing modules
- [ ] Walk every screen on a device against the seeded backend
- [ ] Test a real call between two devices through the local LiveKit

### [blocker] Update §6 of the architecture plan
Decided 2026-11-29: accounts can be created in the app (email sign-up, and
Google/Apple on first sign-in), not only on the website. The app has account
deletion in Settings → Account, which App Store rule 5.1.1(v) requires once an
app creates accounts. `_ARCHITECTURE_PLAN.md` §6 still says "website only".

### [blocker] iOS push
The backend sends through FCM. On iOS the app registers an APNs device token,
which FCM cannot deliver to until the Firebase iOS SDK
(`@react-native-firebase/messaging`) is added. The alternative is to switch
`notify.send_push` to the Expo push service. Android works as is.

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
The players work, but nothing is recorded yet:

- Quiz audio: questions read `audio_asset_id` from `Quiz.questions`, and the
  app plays it at the chosen speed. There is no authoring UI, so clips are
  set by an admin or the seed. The `quiz_audio` upload kind is ready.
- The seed courses have no videos and the seed lessons have no files.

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
