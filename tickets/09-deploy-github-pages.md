# 09 — Deploy to GitHub Pages

Status: blocked (waiting on owner: enable Pages)
Depends on: 08 (for CI tests; deploy can come first if wanted)

## Scope
- GitHub Actions workflow: install, type-check, test, `vite build`, publish `dist` to GitHub Pages.
- Set Vite `base` to the repo path.
- Note: the repo is private; GitHub Pages on a private repo needs a paid plan. Decide: make the repo public, use a paid plan, or deploy elsewhere (e.g. Netlify/Cloudflare Pages/Vercel free tiers).

## Acceptance
- Every push to `main` produces a playable link.

## Implemented
- `.github/workflows/ci.yml`: every push and PR runs `npm ci`, `npm test` and `npm run build`.
- The Pages deploy job is opt-in. It runs on `main` only when the repository variable `DEPLOY_PAGES` is `true`.
- `vite.config.ts` uses `base: './'`, so the build works under any sub-path or host.

## To finish (owner)
Choose one:
1. Make the repo public, or use a plan that allows Pages on private repos. Then go to Settings → Pages → Source: GitHub Actions, and set `DEPLOY_PAGES=true` under Settings → Secrets and variables → Actions → Variables.
2. Or connect the repo to Netlify, Cloudflare Pages or Vercel (build `npm run build`, output `dist`).
