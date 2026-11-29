# Nexly landing site

The public website at nexly.app, as a static Astro site. Separate from the
checkout web app (TODO.md → Web front end), so it stays light.

```bash
cd landing
npm install
npm run dev      # http://localhost:4321
npm run build    # writes dist/
```

## Pages

French is the default at the root; English lives under `/en/`. Every page
has a counterpart, linked by the language switch and by `hreflang` tags.

| Page | French | English |
|---|---|---|
| Home | `/` | `/en/` |
| One per language | `/langues/<slug>/` | `/en/languages/<slug>/` |
| Teach | `/enseigner/` | `/en/teach/` |
| Help (store support URL) | `/aide/` | `/en/help/` |
| Privacy (store privacy URL) | `/confidentialite/` | `/en/privacy/` |
| Account deletion (Google Play) | `/supprimer-mon-compte/` | `/en/delete-account/` |

Routes live in `src/i18n/index.ts`. Each page is one component in
`src/components/` that takes `locale`; the files in `src/pages/` only pick
the locale. Languages come from `src/data/languages.ts`, kept in step with
`backend/app/catalog.py`.

## Design

- One family, Figtree (self-hosted through Fontsource), rounded like the
  wordmark. Logo blue `#1f579a` and orange `#ee7a30`, on indigo `#173a6b`.
- The indigo fields are patterned like Ndop cloth, from the chevrons in the
  logo's ears (`public/ndop.svg`).
- The one loud element is the tonal word (`ToneWord.astro`): a language name
  whose letters sit on a rising and falling pitch line. It is decorative, not
  a transcription of the name's tones.
- No prices, ratings, counts or testimonials: none are real yet.
- The app screens in "How a lesson works" are drawn in CSS, not screenshots.

## Hosting

`dist/` is plain files. On the VPS, serve it with Nginx next to the API:

```nginx
server {
  server_name nexly.app;
  root /srv/nexly/landing/dist;
  error_page 404 /404.html;
  location / { try_files $uri $uri/ =404; }
  location /_astro/ { add_header Cache-Control "public, max-age=31536000, immutable"; }
}
```

## Third-party artwork

- `public/flags/`: from [flag-icons](https://github.com/lipis/flag-icons) (MIT).
- `public/badges/`: the official App Store badge (developer.apple.com) and Google Play badges (play.google.com/intl/.../badges), trimmed to their visible edge. Follow each store's badge guidelines: do not recolour or alter them, and once the app is live they must link to its listing (`STORE_LINKS` in `src/i18n/index.ts`). Apple has no French badge here yet; add Apple's French artwork from its marketing tools when available.
