# Nexly admin

Internal dashboard for trust & safety and operations. It uses the landing
site's design (tokens, pill buttons and tabs, Ndop indigo field).

It runs two ways:

- **Live**: set `VITE_API_URL` (see `.env.example`). Sign in with an account
  that has `User.is_admin` (the dev seed has `admin@nexly.dev`). Data and
  actions go through `/v1/admin` (`backend/app/api/v1/routes/admin.py`), and
  the server writes the audit trail.
- **Demo**: leave it empty. Dummy data, kept in `localStorage`.

```bash
cd admin
npm install
npm run dev        # http://localhost:5174
npm run build      # type-check + production build into dist/
```

| Page | Path | What it does |
|---|---|---|
| Overview | `/` | Open queue count, items past the 24 h promise, median response time, 14-day intake chart, oldest open items |
| Moderation queue | `/queue` | `Report` + `ModerationFlag`, oldest first, filtered by status and source |
| Queue item | `/queue/:id` | Full report or flag, history, other items about the same person; action / dismiss with a note, optional suspend, reopen |
| Users | `/users` | Search and filter everyone |
| User | `/users/:id` | Profile, suspend / reinstate, items about them, reports they filed, payments or payouts, application, history |
| Teacher applications | `/teachers` | Waiting and reviewed, with what is missing |
| Application | `/teachers/:id` | Intro video, bio, documents, approve (needs ID + video) or reject (needs a note) |
| Payouts & payments | `/money` | Friday payouts and Pass payments |
| Payout | `/money/payouts/:id` | Destination, Fapshi ref, error, history, retry |
| Payment | `/money/payments/:id` | Package, credits, payer, Fapshi ref, history |
| Audit trail | `/audit` | Every action, with who, when and why; each entry links to what it acted on |

The screen is a fixed frame: the sidebar and page headers stay put and only
tables and lists scroll. Below 900 px wide or 620 px tall it falls back to a
normal scrolling page. Filters live in the query string, so Back from a
detail page returns to the same tab.

## Actions

Every list row carries its actions, and so does every detail page. Anything
that changes an account or money asks first in a dialog, and anything that
needs a reason asks for it there (5 characters minimum, kept in the audit
trail).

| Where | Actions | API |
|---|---|---|
| Queue | Action (optionally suspend the person), Dismiss, Reopen | `POST /v1/admin/queue/{id}/resolve`, `/reopen` |
| Users | Suspend, Reinstate | `POST /v1/admin/users/{id}/suspension` |
| Applications | Approve (needs an intro video; warns without ID), Reject (note sent to them) | `POST /v1/admin/applications/{id}/review` |
| Payouts | Send now (requested), Check status (processing), Run payouts now | `POST /v1/admin/payouts/{id}/send`, `/check`, `/payouts/run` |
| Payments | Check status (pending) | `POST /v1/admin/payments/{id}/check` |

A failed payout has no retry: its ledger entries go back to the teacher's
balance and the next run (or their next request) pays them.

Tables show 25 rows a page. The API returns every open item and the most
recent closed ones (caps in `admin.py`); move to server-side pagination
before a list passes its cap.

## How the demo data works

- `src/types.ts` is the wire format of `/v1/admin`.
- `src/data.ts` builds dummy data relative to "now", so the 24 h clock always
  has items that are on time, close, and overdue.
- `src/store.tsx` holds both sources behind one `actions` interface. Demo
  state is saved to `localStorage` (`nexly-admin-demo-v3`); **Reset demo
  data** in the sidebar starts over.

## Hosting

Host it on its own subdomain (for example `admin.nexly…`), add that origin to
the API's `CORS_ORIGINS`, and keep it `noindex`.
