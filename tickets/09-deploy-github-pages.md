# 09 — Deploy to GitHub Pages

Status: todo
Depends on: 08 (for CI tests; deploy can come first if wanted)

## Scope
- GitHub Actions workflow: install, type-check, test, `vite build`, publish `dist` to GitHub Pages.
- Set Vite `base` to the repo path.
- Note: the repo is private; GitHub Pages on a private repo needs a paid plan. Decide: make the repo public, use a paid plan, or deploy elsewhere (e.g. Netlify/Cloudflare Pages/Vercel free tiers).

## Acceptance
- Every push to `main` produces a playable link.
