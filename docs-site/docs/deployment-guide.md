---
id: deployment-guide
title: Deployment Guide
sidebar_label: Deployment Guide
audience: developer
tags: [deployment, cloudflare, partyserver, pages, wrangler, ci]
---

# Deployment Guide

This is the canonical deployment reference for Sommelier Arena. It covers all services, CLI-first deployment commands, and a full CI workflow example.

> **Rule of thumb:** use the Wrangler CLI for all deployments; avoid the Cloudflare Dashboard except for one-off manual tasks.

## Architecture

```mermaid
flowchart LR
  Browser -->|HTTPS| Pages[Cloudflare Pages - Frontend]
  Browser -->|WSS| Backend[Worker + Durable Object - PartyServer]
  Pages --> Proxy[Proxy Worker]
  Proxy --> Docs[Docs - Docusaurus on Pages]
  Backend --> SQLite[SQLite - Worker DO storage]
  Browser -->|HTTP| WineAnswers[Wine Answers Worker]
  WineAnswers --> WAKV[Cloudflare KV - WINE_ANSWERS_KV]
```

## Summary of services

- Frontend: Cloudflare Pages (front/)
- Backend: PartyServer Worker + Durable Object (`back/`, config `back/wrangler.jsonc`) — deployed with `npm --prefix back run deploy`
- Wine Answers Worker: Cloudflare Worker (wine-answers-worker/) — deployed with `npx wrangler deploy`
- Docs: Cloudflare Pages (docs-site/)
- Proxy Worker: Cloudflare Worker (proxy-worker/index.ts) — deploy with Wrangler

## Recommended automated flow (CI)

1. Build frontend artifact (`npm --prefix front run build`) and upload to Pages via API or Git push.
2. Build docs (`npm --prefix docs-site run build`) and upload to Pages as a separate Pages project.
3. After Pages projects are deployed, capture their pages.dev URLs and publish the proxy worker with `DOCS_ORIGIN` and other env vars injected via Wrangler or the Pages API.

## Backend (PartyServer Worker)

The backend is a Cloudflare Worker (`back/game.ts`) configured by `back/wrangler.jsonc`: Durable Object binding `Main` → class `GameSession`, migration `v1` with `new_sqlite_classes: ["GameSession"]`, `nodejs_compat`.

Deploy:

```bash
cd back
npx wrangler login    # authenticate (first time)
npx wrangler deploy   # or, from repo root: npm --prefix back run deploy
```

Notes:
- The Worker is published to your own Cloudflare account at `https://sommelier-arena.<your-subdomain>.workers.dev`. WebSocket rooms are served at `/parties/main/:room` (room = 4-digit session code); any other path returns 404.
- SQLite-backed Durable Objects run on the **Workers free plan**.
- When adding, renaming or removing a Durable Object class, add a new entry to `migrations` in `back/wrangler.jsonc`.
- In CI, `npx wrangler deploy` authenticates with the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` env vars.

### HOSTS_KV (not bound)

`back/wrangler.jsonc` does **not** declare a `HOSTS_KV` binding. Session history lives in browser
`localStorage` (the primary mechanism — all reads and writes go through the browser first). The
backend reads `env.HOSTS_KV` and silently skips KV writes when the binding is absent.

> **To enable HOSTS_KV** (works on the free plan):
> 1. `cd back && npx wrangler kv namespace create HOSTS_KV`
> 2. Add `"kv_namespaces": [{ "binding": "HOSTS_KV", "id": "<id>" }]` to `back/wrangler.jsonc`.
> 3. `npm --prefix back run deploy`

## Cloudflare KV (WINE_ANSWERS_KV)

The Wine Answers Worker serves curated answer suggestions for the session creation form.

### Deploy

```bash
cd wine-answers-worker
npx wrangler deploy
```

### KV namespace (WINE_ANSWERS_KV)

Create the KV namespace and bind it:

```bash
npx wrangler kv:namespace create "WINE_ANSWERS_KV" --account-id $CF_ACCOUNT_ID
# Add the namespace ID to wine-answers-worker/wrangler.toml bindings
```

### Environment variables

| Variable | Value |
|----------|-------|
| `ADMIN_SECRET` | Secret token for admin write access — set via `wrangler secret put ADMIN_SECRET` |

## Cloudflare Pages (Frontend & Docs)

### Frontend (Pages project)

- Root dir: `front`
- Build command: `npm run build`
- Output dir: `dist`

**Required build environment variables** (set in Cloudflare Pages → Settings → Environment Variables):

| Variable | Value | Why |
|----------|-------|-----|
| `PUBLIC_PARTYKIT_HOST` | `sommelier-arena.<your-subdomain>.workers.dev` (host only, no scheme) | Backend WebSocket host — baked into the JS bundle at build time |
| `PUBLIC_WINE_ANSWERS_URL` | `https://sommelier-arena-wine-answers.<subdomain>.workers.dev` | Wine answer suggestions API — baked into the JS bundle at build time |

> ⚠️ **Both env vars are required.** They are embedded into the frontend at **build time** by
> Astro — not at runtime. If either is missing, the frontend falls back to `localhost` defaults
> which do not work in production. Symptoms: comboboxes show no suggestions; admin dashboard
> shows "Failed to fetch".
>
> After setting or changing these variables, **trigger a new Pages deployment** (push a commit
> or use the "Retry deployment" button in the Cloudflare dashboard).

### Docs (Pages project)

- Root dir: `docs-site`
- Build command: `npm run build`
- Output dir: `build` or as configured in docusaurus

## Proxy Worker (wrangler)

Use Wrangler to build & publish the TypeScript proxy worker (recommended):

```toml
# wrangler.toml (example)
name = "sommelier-arena-proxy"
main = "proxy-worker/index.ts"
compatibility_date = "2026-03-24"
```

Publish (example):

```bash
npx wrangler whoami
# Deploy with DOCS_ORIGIN injected (replace with actual pages.dev domain)
npx wrangler deploy --var DOCS_ORIGIN=https://sommelier-arena-docs.pages.dev
```

To create a route for `/docs*` programmatically, use the Cloudflare REST API:

```bash
curl -X POST "https://api.cloudflare.com/client/v4/zones/${ZONE_ID}/workers/routes" \
  -H "Authorization: Bearer $CF_API_TOKEN" \
  -H "Content-Type: application/json" \
  --data '{ "pattern": "sommelier-arena.ducatillon.net/docs*", "script": "sommelier-arena-proxy" }'
```

## Verification

- Visit `https://sommelier-arena.ducatillon.net/docs` and confirm the docs load.
- Confirm frontend loads at configured custom domain and connects to the backend Worker via `PUBLIC_PARTYKIT_HOST`.

## Rollback

- Cloudflare Pages: rollback via Pages → Deployments.
- Workers: re-deploy previous bundle via Wrangler with the previous commit.

## Notes & CI recommendations

- Do not hard-code `DOCS_ORIGIN`; inject via CI or Wrangler `--var`.
- Store `CF_API_TOKEN`, `CF_ACCOUNT_ID`, `ZONE_ID` in GitHub Actions secrets and use them in CI steps.
- `PUBLIC_PARTYKIT_HOST` is baked into the frontend at build time. The backend host is static (`sommelier-arena.<your-subdomain>.workers.dev`): pass it as an env var when running `npm run build` in CI. After changing it in Pages, redeploy the front.

## CI/CD deployment workflow

The deployment sequence is the same regardless of your hosting provider:

1. **Deploy backend** (Cloudflare Worker, `npm --prefix back run deploy`).
2. **Build and deploy docs** site.
3. **Build frontend** with `PUBLIC_PARTYKIT_HOST` baked in, then deploy to your static host.
4. **Deploy proxy worker** (if applicable) with the docs origin URL injected.

The example below uses **Cloudflare** (Pages + Workers + Wrangler). Adapt the deploy commands for your provider — the build steps and environment variable injection are identical.

> **Other providers:** Replace `npx wrangler pages publish` with `vercel --prod` (Vercel), `netlify deploy --prod` (Netlify), or your provider's CLI. The backend deploy step (`npm --prefix back run deploy`) is the same everywhere.

Save as `.github/workflows/deploy.yml` (manual trigger — adapt for push-to-main):

```yaml
name: CI/CD Deployment
on:
  workflow_dispatch:  # run manually; change to push: {branches: [main]} for auto-deploy

jobs:
  deploy:
    runs-on: ubuntu-latest
    env:
      CF_API_TOKEN: ${{ secrets.CF_API_TOKEN }}
      CF_ACCOUNT_ID: ${{ secrets.CF_ACCOUNT_ID }}
      CF_PAGES_PROJECT_NAME: ${{ secrets.CF_PAGES_PROJECT_NAME }}
      ZONE_ID: ${{ secrets.ZONE_ID }}
      CLOUDFLARE_API_TOKEN: ${{ secrets.CF_API_TOKEN }}    # read by wrangler
      CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CF_ACCOUNT_ID }}  # read by wrangler
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: '24'

      - name: Install backend dependencies
        run: npm --prefix back ci

      # 1. Deploy backend Worker (back/wrangler.jsonc)
      - name: Deploy backend
        run: npm --prefix back run deploy

      - name: Deploy Wine Answers Worker
        run: |
          cd wine-answers-worker
          npx wrangler deploy

      # 2. Build and deploy docs site
      - name: Build docs
        run: npm --prefix docs-site ci && npm --prefix docs-site run build

      - name: Deploy docs to Cloudflare Pages
        # Replace with: vercel --prod ./docs-site/build  OR  netlify deploy --prod --dir docs-site/build
        run: npx wrangler pages deploy ./docs-site/build --project-name sommelier-arena-docs

      # 3. Build frontend with baked-in backend host and Wine Answers URL, then deploy
      - name: Build frontend
        run: |
          npm --prefix front ci
          PUBLIC_PARTYKIT_HOST=${{ secrets.PUBLIC_PARTYKIT_HOST }} \
          PUBLIC_WINE_ANSWERS_URL=${{ secrets.PUBLIC_WINE_ANSWERS_URL }} \
          npm --prefix front run build

      - name: Deploy frontend to Cloudflare Pages
        # Replace with: vercel --prod ./front/dist  OR  netlify deploy --prod --dir front/dist
        run: npx wrangler pages deploy ./front/dist --project-name $CF_PAGES_PROJECT_NAME

      # 4. Deploy proxy worker with docs origin injected (Cloudflare-specific)
      - name: Deploy proxy worker
        run: |
          npx wrangler deploy proxy-worker/index.ts \
            --account-id $CF_ACCOUNT_ID \
            --var DOCS_ORIGIN=https://sommelier-arena-docs.pages.dev
```

**Required GitHub Secrets:**
| Secret | Value |
|--------|-------|
| `CF_API_TOKEN` | Cloudflare API token (Workers:Edit, Pages:Edit, Zone:Edit) |
| `CF_ACCOUNT_ID` | Your Cloudflare account ID |
| `CF_PAGES_PROJECT_NAME` | Pages project name for the frontend (e.g. `sommelier-arena`) |
| `ZONE_ID` | Zone ID for `ducatillon.net` (needed only for custom routes) |
| `ADMIN_SECRET` | Secret token for Wine Answers Worker admin access |
| `PUBLIC_WINE_ANSWERS_URL` | URL of the Wine Answers Worker (baked into frontend at build time) |
| `PUBLIC_PARTYKIT_HOST` | Backend host `sommelier-arena.<your-subdomain>.workers.dev` (baked into frontend at build time) |

<!-- end canonical deployment doc -->
