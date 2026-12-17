# Deploying Site Collect

Static PWA → **GitHub Pages**, deployed by `.github/workflows/pages.yml` on every
push to `main` (typecheck → tests → build → deploy).

| | |
|---|---|
| Live URL | https://ucrew-uofu.github.io/Site-Data-Collection/ |
| Repo | https://github.com/UCREW-UofU/Site-Data-Collection |

## One-time setup

Repo → **Settings → Pages → Build and deployment → Source: GitHub Actions**.
Then push to `main` (or run the workflow manually from the Actions tab).

## How it works

- `VITE_BASE` is set by the workflow to `/<repo-name>/`. Locally it defaults to `/`.
  Using a custom domain at the root? Set `VITE_BASE: /` in the workflow.
- Pages has no SPA rewrites, so the workflow copies `index.html` to `404.html`
  so deep links and hard refreshes load the app.
- The service worker and PWA manifest are scoped to the base path.

## Moving from Cloudflare — read before switching

Browser data (IndexedDB) is per-origin. Anyone with un-exported work on
`site-collect.pages.dev` must **Export my bundle** there first; the new URL
starts empty. Everyone must reinstall the PWA from the new URL.

## Removed

"Email to lead" and its Cloudflare Pages Function were dropped. Use
**Export bundle** (share sheet / download) and upload the ZIP to OneDrive →
**UCREW → Assessment file** (see `docs/ONEDRIVE-EXPORT.md`).
