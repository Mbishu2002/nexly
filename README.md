# Nexly

Language-learning marketplace for Cameroon — a two-sided platform connecting
heritage-language teachers with students. Live one-to-one video lessons,
messaging, booking, and pre-recorded courses, in French and English.

```
nexly/
├── frontend/   React Native + Expo app        (see frontend/README.md)
├── backend/    FastAPI + Postgres API         (see backend/README.md)
├── web/        Vite + React: the web app + Pass checkout (see web/README.md)
├── admin/      Vite + React: admin dashboard  (see admin/README.md)
├── landing/    Astro marketing site
└── design/     Stitch source designs & the architecture plan
```

## Quick start

```bash
# API + Postgres + Redis + LiveKit
cd backend
cp .env.example .env
docker compose up -d                 # postgres, redis, livekit (ws://localhost:7880)
python -m venv .venv && .venv/Scripts/activate
pip install -e ".[dev]"
alembic upgrade head
python -m app.db.seed                # all demo data (see below)
uvicorn app.main:app --reload --host 0.0.0.0   # http://localhost:8000/docs

# App
cd ../frontend
cp .env.example .env.local           # EXPO_PUBLIC_API_URL=http://<your LAN IP>:8000
npm install
npx expo install --fix               # aligns native module versions with the SDK
npx expo prebuild --clean            # LiveKit/WebRTC need a dev build, not Expo Go
npx expo run:android                 # or run:ios
```

Sign in with **franck@nexly.dev** (learner), **henriette@nexly.dev**
(teacher) or **admin@nexly.dev** (admin dashboard), password `nexly-dev-password`. New accounts can be created in the
app (email, Google or Apple) or on the website; Settings → Account deletes one.

Live video needs a development build: `@livekit/react-native` and
`@livekit/react-native-webrtc` are native modules that Expo Go does not
contain. On web the classroom shows a placeholder instead of video.

## How the two fit together

Every screen reads through one seam, `frontend/lib/api/index.ts`, which
exports the HTTP adapter. There is no mock data in the app: all demo content
(teachers, lessons, courses, threads, group sessions, earnings) lives in the
backend dev seed, `backend/app/db/seed.py`, so the app always exercises the
real API.

```
screens  ->  lib/api/index.ts  ->  httpAdapter  ->  fetch()  ->  backend/
```

`frontend/lib/api/types.ts` is the `NexlyApi` contract and the wire format
`backend/app/schemas.py` must satisfy. `backend/tests/test_contract_coverage.py`
parses every call out of `httpAdapter.ts` and fails if the server lacks the
route; `backend/tests/test_dev_seed.py` walks every screen's endpoints against
the seed.

### Language

Two kinds of text, resolved two different ways:

| Kind | Source | Resolved by |
|---|---|---|
| UI chrome (buttons, labels) | `frontend/lib/i18n/strings.ts` | `t("section", "key")` |
| Content (bios, lesson topics) | the API | `Accept-Language` per request |

Screens only ever receive plain strings. The server resolves content from
paired `*_fr` / `*_en` columns. French is the fallback.

## Two constraints worth knowing

**No prices or checkout in the app.** Per `design/stitch/_ARCHITECTURE_PLAN.md`
§6, the mobile apps must never show a price, a checkout, or a link to one —
that is what keeps them outside Apple's in-app purchase requirement. Students
buy lesson packages on the web via Fapshi mobile money; the app spends the
resulting Pass credits. This is enforced, not just documented: the mobile
`Teacher` DTO has no rate field on either side of the wire, all money routes
live under `/v1/web/`, and `backend/tests/test_contract.py` fails the build if
either slips.

**Chart colors are validated, not chosen by eye.** `frontend/lib/theme.ts`
exports a `chart` token set that passes all six checks of the dataviz
validator. The obvious Material 3 picks fail: `primary` `#003e80` is outside the
lightness band, and `primary`↔`tertiary` is ΔE 12.0 in normal vision — genuinely
indistinguishable.

## Stack

| Layer | Choice |
|---|---|
| Mobile | React Native + Expo (expo-router) |
| Web | Vite + React (`web/`): the full app in the browser, plus Pass checkout |
| API | FastAPI (Python 3.12+) |
| Database | PostgreSQL (on the VPS, or managed) |
| Live video | LiveKit, self-hosted (tokens + room webhooks) |
| Payments | Fapshi mobile money, **web only** |
| Auth | email + password, Google, Apple |
| Jobs | Redis + Arq (reminders, settlement, transcoding) |
| Messaging | WebSocket + Redis pub/sub |
| Storage | Any S3-compatible store: OVH Object Storage, MinIO or Cloudflare R2 |
| Email / Push | Resend, Firebase Cloud Messaging |
| Analytics | PostHog (server-side) |

Full reasoning, the phased roadmap and the open decisions are in
`design/stitch/_ARCHITECTURE_PLAN.md`.

## Hosting on one VPS (OVH)

Nothing here needs Neon or Cloudflare. A single VPS runs the API, the
worker, Postgres, Redis and LiveKit from `docker-compose.yml`:

```bash
cd backend && docker compose --profile app up -d --build
```

The API container runs `alembic upgrade head` on start. The worker image
includes ffmpeg for video transcoding; give the VPS enough CPU for it (an
encode of a 10-minute 1080p lesson takes a few minutes on 4 vCPU).

- **Database.** Postgres on the VPS. OVH's daily backup snapshots the whole
  machine. That is a good baseline, but it rolls back everything at once and
  stays inside OVH. Add a nightly logical dump sent off the box:

  ```cron
  0 3 * * * cd /srv/nexly/backend && docker compose exec -T db pg_dump -U nexly -Fc nexly | aws s3 cp - "s3://nexly-backups/$(date +\%F).dump" --endpoint-url "$S3_ENDPOINT_URL"
  ```

- **Media.** Keep videos off the VPS disk. Set `S3_ENDPOINT_URL` and
  `S3_REGION` to OVH Object Storage (S3-compatible, same datacenter), or run
  MinIO. Cloudflare R2 is only used when `S3_ENDPOINT_URL` is empty.
- **Payouts.** Create a separate Fapshi *payout service* and set
  `FAPSHI_PAYOUT_API_USER` / `FAPSHI_PAYOUT_API_KEY`. Live payouts must be
  enabled by Fapshi support, the service balance must be funded from the
  Fapshi dashboard before each Friday run, and if IP whitelisting is on,
  whitelist the VPS IP. Set `PAYOUT_NUMBER_KEY` and back it up: losing it
  makes every stored payout number unreadable.
- **LiveKit.** Set `LIVEKIT_NODE_IP` to the VPS public IP. Open TCP 7880 and
  7881 and UDP 50000–50100. Put TLS in front of 7880 (`wss://`), because
  mobile clients refuse plain `ws://` outside development. Choose a plan
  with good bandwidth: video is the heaviest load on the box.

## What's left

See **[TODO.md](TODO.md)**. In short: nothing is deployed, the web checkout
(`web/`) has not yet run a real Fapshi sandbox payment, and the admin
moderation dashboard does not exist yet.
