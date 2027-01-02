---
id: tech-stack
title: "Tech Stack & Principles"
sidebar_label: Tech Stack
---

# Tech Stack

## Production stack (v0.5.0)

Before 0.5.0, the backend ran on the hosted PartyKit platform (`partykit`, inside PartyKit's Cloudflare account). It now runs on PartyServer in our own Cloudflare account; see [What's new in v0.5.0](intro.md#whats-new-in-v050).

| Layer | Technology | Notes |
|-------|-----------|-------|
| Frontend | **Astro 6** (static) + **React 19** islands | Zero JS by default; interactivity only where needed |
| Styling | **Tailwind CSS v4** | CSS-first config — no `tailwind.config.mjs`; settings live in `front/src/styles/tailwind.css` |
| UI Components | **@headlessui/react** | Accessible, unstyled primitives (combobox, dialog, etc.) |
| State | **Zustand** | One store each for host and participant |
| WebSockets | **PartySocket** (`partysocket`) | Drop-in wrapper with auto-reconnect |
| Backend | **PartyServer** (`partyserver` on Cloudflare Workers + Durable Objects) | One DO instance per game session; deployed with Wrangler |
| Persistence | **Durable Object storage** (SQLite-backed) | Game state survives DO eviction |
| Session index | **Browser localStorage** | Host session list per device — `sommelier-arena-host-{hostId}` key (KV binding disabled; see [Data Persistence](./data-persistence.md#cloudflare-kv--hosts_kv-disabled)) |
| Wine answers | **Cloudflare KV** (`WINE_ANSWERS_KV` namespace) | Category → JSON array of curated answer strings |
| Wine Answers Worker | **Cloudflare Worker** (`wine-answers-worker/`) | REST API for curated answer suggestions (port 1998 locally) |
| DNS + TLS | **Cloudflare** (`ducatillon.net`) | Managed; zero cert renewal |
| Docs proxy | **Cloudflare Worker** (`proxy-worker/index.ts`) | Routes `/docs/*` to Docusaurus Pages project |

## Design principles

1. **No server to maintain** — Durable Objects are managed infrastructure; no VMs, no Docker in production.
2. **€0/month** — Cloudflare free tier covers all traffic for a casual dinner-party app.
3. **Islands architecture** — Astro renders everything at build time; React hydrated only for the game UI.
4. **State machine discipline** — All business logic in the `back/` module (split across `game.ts`, `utils.ts`, `constants.ts`, `scoring.ts`, `timer.ts`). The frontend projects server state.

:::warning Deploy after backend changes
Any edit to files under `back/` must be deployed to Cloudflare:
```bash
npm --prefix back run deploy
```
The `proxy-worker` does **not** need redeployment for backend-only changes.
:::
5. **Single source of truth** — Session state is DO built-in storage. No database, no ORM.

## Backend

`back/` — PartyServer Durable Object game logic (`GameSession extends Server` in `back/game.ts`), configured by `back/wrangler.jsonc`. This is the real-time game server.

## Why PartyServer?

| Concern | Plain DO | PartyServer |
|---------|----------|-------------|
| Rooms & routing | Hand-written `idFromName()` + fetch routing | `routePartykitRequest` → `/parties/main/:room` |
| Connections & fan-out | Manual `this.ctx.getWebSockets()` | `getConnection()`, `broadcast()` |
| Hibernation | Manual WebSocket hibernation API | Built in |
| Tooling | `wrangler dev` / `wrangler deploy` | Same — standard Wrangler, runs in your own Cloudflare account |
| Free tier | Yes (SQLite-backed DOs) | Yes |
