---
id: configuration
title: Configuration & Environments
sidebar_label: Configuration & Environments
audience: developer
tags: [config, env, deployment, local, docker, nginx]
---

# Configuration & Environments

This page is the single reference for how Sommelier Arena is configured across the three environments you will encounter:

| | **Mode A — Local dev** | **Mode B — Docker** | **Production** |
|---|---|---|---|
| **Frontend** | Astro dev server `http://localhost:4321` | nginx container `http://localhost:4321` | Cloudflare Pages (CDN) |
| **Backend (PartyServer Worker)** | `npm --prefix back run dev` `ws://localhost:1999` | `back` container (`wrangler dev`, exposed `:1999`) | Cloudflare Workers + Durable Objects |
| **Wine Answers Worker** | `npx wrangler dev` `http://localhost:1998` (optional) | wine-answers container `http://localhost:1998` | Cloudflare Worker |
| **Documentation** | Docusaurus dev `http://localhost:3002` | Docusaurus container `http://localhost:3002` | Cloudflare Pages (separate project) |
| **DO storage** (`ctx.storage`) | ✅ Local SQLite in `back/.wrangler/state` (persists across restarts) | ⚠️ Inside the container (lost on `docker-compose down`) | ✅ SQLite per DO |
| **Cloudflare KV** (`HOSTS_KV`) | ❌ Not bound | ❌ Not bound | ❌ Not bound (see note) |
| **Cloudflare KV** (`WINE_ANSWERS_KV`) | ❌ Not available (worker uses file-based local KV in `.wrangler/state/`) | ❌ Not available (worker uses file-based local KV in `.wrangler/state/`) | ✅ Real KV namespace |
| **Browser localStorage** | ✅ Works | ✅ Works | ✅ Works |

---

## Environment variables

### Frontend (`front/`)

Copy `front/.env.example` → `front/.env.local` for local development:

```bash
cd front && cp .env.example .env.local
```

| Variable | Mode A (local) | Mode B (Docker) | Production |
|---|---|---|---|
| `PUBLIC_PARTYKIT_HOST` | `localhost:1999` (direct to `wrangler dev`) | `localhost:1999` (baked at Docker build time; frontend build is configured to connect to the backend at host port 1999; nginx serves static files only) | `sommelier-arena.<your-subdomain>.workers.dev` (host only; redeploy the front after changing it) |
| `PUBLIC_WINE_ANSWERS_URL` | `http://localhost:1998` (direct to wine-answers dev) | `http://localhost:1998` (wine-answers container exposed on host port 1998) | `https://<wine-answers-worker>.workers.dev` |
| `PUBLIC_DOCS_URL` | *(optional)* `http://localhost:3002/docs` | *(optional)* `http://localhost:3002/docs` | `https://your-domain/docs` |

> **Docker note:** In Mode B, `PUBLIC_PARTYKIT_HOST` is a Docker build arg baked into the Astro static build — do **not** rely on `.env.local` for Docker builds. Pass it via `docker-compose.yml` or `docker build --build-arg`.

### Backend & Storage

The backend is a **PartyServer Durable Object** (`GameSession extends Server` in `back/game.ts`) served by a Cloudflare Worker. `ctx.storage` is the DO's built-in SQLite-backed storage. There is no separate database.

Configuration comes from:
- `back/wrangler.jsonc` — Worker entry (`game.ts`), DO binding `Main` → `GameSession`, `new_sqlite_classes` migration, `nodejs_compat`, optional KV bindings
- `wrangler secret put` or CI secrets — production secrets (no `.env` file)

| Storage key | Contents |
|---|---|
| `'state'` | Full `SavedState` snapshot (restored after DO eviction) |
| `'hostId'` | Host re-authentication token |
| `'participant:{pseudonym}'` | Participant state (score, answers) — keyed by `ADJECTIVE-NOUN` pseudonym |
| `'response:{participantId}:{questionId}'` | Answer record for accurate scoring |

- **Local**: `wrangler dev` persists storage in `back/.wrangler/state` across restarts; delete that folder to reset sessions.
- **Docker**: storage lives inside the `back` container; `docker-compose down` clears all sessions.
- **Production**: SQLite-backed. `onStart()` in `back/game.ts` reads saved state when the DO wakes from cold storage.

> `back/wrangler.jsonc` does not bind `HOSTS_KV`. Session history is **localStorage-only** everywhere. See [Data Persistence](./data-persistence.md#cloudflare-kv--hosts_kv-disabled) for enabling instructions.

Copy `docs-site/.env.example` → `docs-site/.env`:

```bash
cd docs-site && cp .env.example .env
```

| Variable | Local | Docker | Production |
|---|---|---|---|
| `DOCS_BASE_URL` | `/` (root) | `/docs` (baked at build time) | `/docs` (Cloudflare Pages base path) |

---

## Master config comparison

All layers in one view:

| Layer | Setting | Mode A (local) | Mode B (Docker) | Production |
|---|---|---|---|---|
| **Frontend** | `PUBLIC_PARTYKIT_HOST` | `front/.env.local` → `localhost:1999` | Docker build arg → `localhost:1999` | Cloudflare Pages env → `sommelier-arena.<your-subdomain>.workers.dev` |
| **Frontend** | `PUBLIC_WINE_ANSWERS_URL` | `front/.env.local` → `http://localhost:1998` | Docker build arg → `http://localhost:1998` | Cloudflare Pages env → `https://<worker>.workers.dev` |
| **Frontend** | Serving | Astro dev server `:4321` | nginx container (mapped `4321:4321`) | Cloudflare Pages CDN |
| **Backend** | PartyServer Worker | `npm --prefix back run dev` | `back` container running `wrangler dev` (exposed `:1999`) | Cloudflare Workers (Durable Objects) |
| **Backend** | DO storage | Local SQLite in `back/.wrangler/state` (persists across restarts) | Inside the container (lost on `docker-compose down`) | SQLite (persistent across DO evictions) |
| **Backend** | `HOSTS_KV` | Not bound in `back/wrangler.jsonc` in any environment. Session history is localStorage-only. |
| **Wine Answers** | Serving | `npx wrangler dev` `:1998` (optional) | wine-answers container (mapped `1998:1998`) | Cloudflare Worker |
| **Wine Answers** | `WINE_ANSWERS_KV` | File-based local KV (`.wrangler/state/`) — seeded via `npm run seed` | File-based local KV (`.wrangler/state/`) — seeded via `npm run seed` | Cloudflare KV namespace |
| **Wine Answers** | `ADMIN_SECRET` | Set in `.dev.vars` or env | Docker env var | `wrangler secret put ADMIN_SECRET` |
| **Docs** | Serving | Docusaurus dev `:3002` | nginx container (mapped `3002:80`) | Cloudflare Pages (`/docs`) |
| **Docs** | `DOCS_BASE_URL` | `/` | `/docs` | `/docs` |
| **Proxy Worker** | `DOCS_ORIGIN` | N/A | N/A | Injected via Wrangler `--var` or Worker env |
| **Deployment** | Command | `npm --prefix back run dev` | `docker-compose up --build` | `git push` (Pages) + `npm --prefix back run deploy` (backend) + `npx wrangler deploy` (workers) |

---

## nginx.conf explained

The Docker `front` container uses **nginx** as a static file server. Here's what `front/nginx.conf` does and why:

### What it does

```nginx
# 1. Listen on container port 4321 (Docker maps host port 4321 → container 4321)
listen 4321;

# 2. Use relative Location headers for safer SPA routing
absolute_redirect off;

# 3. SPA routing: serve index.html for any unknown path (/host, /play, ...)
location / {
    try_files $uri $uri/index.html /index.html;
}
```

**Why nginx:**
- Astro builds to **pure static files** (`output: static` in `astro.config.mjs`) — no Node.js server runs at request time. nginx serves these HTML/JS/CSS files.
- `absolute_redirect off` keeps Location headers relative (`/host/` instead of `http://localhost:4321/host/`), which is safer for SPA routing in various Docker/proxy setups.
- `try_files $uri $uri/index.html /index.html` is the standard SPA pattern: nginx checks for the exact file, then `path/index.html`, then falls back to `index.html` — no redirect triggered for `/host` or `/play`.

**WebSocket traffic** goes directly from the browser to `localhost:1999` (the `back` container exposed on host port 1999). nginx does not proxy WebSocket connections — no `/parties/` location block needed.

### Why we need it for E2E tests

The Playwright E2E tests run against the Docker stack (Mode B). Without nginx:
1. There's no server to serve the Astro static build

### Alternatives to nginx

| Alternative | Trade-offs |
|---|---|
| **Caddy** | Simpler config syntax, auto-HTTPS; same capabilities. Swap `nginx:alpine` for `caddy:alpine` and replace `nginx.conf` with a `Caddyfile`. |
| **Mode A (no Docker)** | `npm run dev` in `front/` uses Astro's built-in dev server on `:4321`. SPA routing works natively. No nginx needed. This is the **recommended** approach for daily development. |
| **Apache httpd** | Heavier; works but nginx:alpine is smaller. |
| **Node.js + http-proxy-middleware** | More complex Docker setup; not production-like. |

> For local development (**Mode A**), you never need nginx. nginx is only required for the production-like Docker build used in E2E tests (**Mode B**).

---

## Storage layers

### 1. Browser `localStorage` — always available

| Key | Contents | Used by |
|---|---|---|
| `sommelier-arena-host-{hostId}` | `SessionListEntry[]` — host's session history | Host Dashboard |
| `sommelier-arena-rejoin` | `{ id, code }` — participant rejoin credential (pseudonym + session code) | Participant rejoin |

Works identically in all environments. Managed by `front/src/lib/sessionStorage.ts`.

> ⚠️ **Session history note**: `back/wrangler.jsonc` does not bind `HOSTS_KV`. Session history is
> **localStorage-only** in all environments — local dev, Docker, and production. Use the 🗑
> button in the Host Dashboard to clean up stale sessions.

### 2. Durable Object storage (`ctx.storage`)

| Key | Contents |
|---|---|
| `'state'` | Full `SavedState` snapshot (restored after DO eviction) |
| `'hostId'` | Host re-authentication token |
| `'participant:{pseudonym}'` | Participant state (score, answers) — keyed by their ADJECTIVE-NOUN pseudonym |
| `'response:{participantId}:{questionId}'` | Answer record for accurate scoring |

- **Local**: persisted in `back/.wrangler/state` across `wrangler dev` restarts; delete that folder to reset sessions.
- **Docker**: inside the `back` container; `docker-compose down` clears all sessions.
- **Production**: SQLite-backed. `onStart()` in `back/game.ts` reads saved state when the DO wakes from cold storage.

### 3. Cloudflare KV (`WINE_ANSWERS_KV`) — production only

Curated answer suggestions for the session creation form. Managed by the Wine Answers Worker. See [Data Persistence](./data-persistence.md) for the full KV schema.

---

## Testing & Preview (docs site)

### Docusaurus local preview matching production

Production serves docs at `/docs` (via the Proxy Worker). To preview with the same path locally:

```bash
cd docs-site
npm run build:local   # builds with DOCS_BASE_URL=/docs
npm run serve:docs    # serves at http://localhost:3002/docs
```

> Do **not** open `build/index.html` directly with `file://` when the build used `/docs` — asset paths are absolute and the browser won't find them.

### Preview at root (simpler)

```bash
cd docs-site
npm run build         # builds with DOCS_BASE_URL=/
npx docusaurus serve  # serves at http://localhost:3000/
```

### Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `http://localhost:3002/docs` refuses connection | Serve script not running | Run `npm run serve:docs` |
| "Your site did not load properly" banner | Opened `build/index.html` with `file://` | Use `npm run serve:docs` instead |
| Session history missing after `docker-compose down` | Expected in Docker — DO storage lives in the container | Use localStorage; no fix needed |
| Participant can't rejoin after `back/.wrangler/state` was deleted or the Docker stack was recreated | DO storage reset | Expected; restart the session |
| Session list only shows in one browser | KV not available locally | Expected; localStorage is per-browser |
