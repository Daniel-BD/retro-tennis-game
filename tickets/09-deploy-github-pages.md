# 09 — Deploy to GitHub Pages

Status: done (owner must set Settings → Pages → Source: GitHub Actions once)
Depends on: 08 (for CI tests; deploy can come first if wanted)

## Scope
- GitHub Actions workflow: install, type-check, test, `vite build`, publish `dist` to GitHub Pages.
- Set Vite `base` to the repo path.
- The repo is public, so GitHub Pages is free.

## Acceptance
- Every push to `main` produces a playable link.

## Implemented
- `.github/workflows/ci.yml`: every push and PR runs `npm ci`, `npm test` and `npm run build`.
- Every push to `main` deploys `dist` to GitHub Pages: https://daniel-bd.github.io/retro-tennis-game/
- `vite.config.ts` uses `base: './'`, so the build works under any sub-path or host.

## One-time setup (owner)
Settings → Pages → Build and deployment → Source: **GitHub Actions**.
