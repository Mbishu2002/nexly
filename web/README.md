# Nexly web (Pass checkout)

Where learners buy lesson Passes. The mobile apps show no prices and no
checkout (see the root README), so this is the only place money comes in.

Vite + React + TypeScript, no router or state library. Four pages:

| Path | Page |
|---|---|
| `/` | What a Pass is, the packages and their prices (`GET /v1/web/packages`) |
| `/sign-in?next=` | Sign in or create an account (the same account as the app) |
| `/checkout/:packageId` | Mobile Money number, then `POST /v1/web/checkout` and a redirect to Fapshi |
| `/checkout/return?payment=` | Where Fapshi sends the payer back; polls `GET /v1/web/payments/{id}` |

## Run

```bash
cp .env.example .env      # VITE_API_URL=http://localhost:8000
npm install
npm run dev               # http://localhost:5173
```

The backend must allow the origin (`CORS_ORIGINS`) and know where to send
payers back (`WEB_BASE_URL`, default `http://localhost:5173`).

## Build and host

`npm run build` type-checks and writes static files to `dist/`. Any static
host works, with one rule: serve `index.html` for every path (an SPA
fallback), or `/checkout/return` is a 404 when Fapshi redirects to it.

| Variable | Default | |
|---|---|---|
| `VITE_API_URL` | `http://localhost:8000` | The API |
| `VITE_SITE_URL` | `https://nexly.app` | The landing site, for the Help and Privacy links |

## How credits arrive

The Fapshi webhook and the return page's polling both settle a payment.
Whichever lands first grants the credits, and only once
(`apply_status` in `backend/app/api/v1/routes/payments.py`). If the payer
closes the tab, the webhook still credits them.

## Not done yet

- Sign in with Google or Apple. Accounts created that way in the app have no
  password, so they cannot sign in here yet. Needs a web OAuth client and the
  backend to accept its audience.
- Teacher and course landing pages (SSR, for search engines).
- Password reset. The backend has no route for it yet.
