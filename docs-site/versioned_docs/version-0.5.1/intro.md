---
id: intro
title: Sommelier Arena Docs
sidebar_label: Introduction
slug: /
---

# Sommelier Arena

A real-time blind wine tasting quiz — Kahoot-style, €0/month to host, zero cold starts.

## How it works

A **host** creates a tasting with one or more wines. Each wine gets five questions (color, region, grape variety, vintage year, wine name). **Participants** join via a 4-digit code on their phone, answer live as the host controls the pace, and compete on a leaderboard.

Everything runs on **Cloudflare**: the frontend is a static Astro site on Cloudflare Pages; the game backend is a PartyServer Durable Object on a Cloudflare Worker that runs on **our own** Cloudflare account (free plan), deployed with Wrangler; session lists are stored in **browser localStorage**.

## Core concepts

- **Session** — a single game instance, identified by a randomly generated 4-digit numeric code (e.g. `4821`).
- **Round** — one wine. Each round has exactly 5 questions played back-to-back. The leaderboard is shown after all 5 questions, before the next wine begins.
- **Question** — one of the 5 fixed-category questions for a wine: `color`, `region`, `grape_variety`, `vintage_year`, `wine_name`. The host pre-fills the correct answer and 3 distractors.

## Key rules

| Rule | Value |
|------|-------|
| Max players | 10 (lobby rejects extra joins) |
| Questions per wine | 5 (fixed categories) |
| Timer per question | Configurable 15–120 s (default 60 s) |
| Scoring | 100 pts correct · 0 pts wrong/unanswered |
| Answer changing | Allowed until host reveals — no first-tap lock |
| Mid-session joins | Not allowed once first round starts |
| Persistence | DO storage (SQLite) in production; local SQLite in `back/.wrangler/state` in local dev |

## What's new in v0.5.0

The hosted PartyKit platform shut down on 23 October 2026, and the game backend went with it. The backend already ran on Cloudflare Durable Objects, but inside PartyKit's Cloudflare account and through PartyKit's tooling. It now runs on PartyServer, in our own account.

| | Before (0.4.0) | Now (0.5.0) |
|---|---|---|
| Server library | `partykit` (`implements Party.Server`) | `partyserver` (`extends Server`), the Cloudflare-maintained successor |
| Where the backend runs | PartyKit's Cloudflare account (hosted platform) | Our own Cloudflare account (Workers free plan) |
| Backend host | `<project>.<user>.partykit.dev` | `<name>.<subdomain>.workers.dev` |
| Deploy | `npx partykit deploy`, through the PartyKit API | `npm --prefix back run deploy` (`wrangler deploy`), straight to Cloudflare |
| Config | `partykit.json` at the repo root | `back/wrangler.jsonc` |
| Local dev | `npx partykit dev` | `npm --prefix back run dev` (`wrangler dev`), same port 1999 |
| Backend tests | none | integration tests running in the real Workers runtime |
| Question timer | `alarm()` was never called, so answers were not auto-revealed | `onAlarm()` reveals answers when time runs out, and a test covers it |
| Players and frontend | — | Unchanged (`partysocket`, same `/parties/main/:room` URL); only `PUBLIC_PARTYKIT_HOST` points at the new host |

Upgrading a self-hosted 0.4.0 instance? Follow the [Deployment Guide](deployment-guide.md). The 0.4.0 docs are still available from the version menu.

## Who are you?

| I am… | Start here |
|-------|-----------|
| A **developer** setting up locally | [Quick Start](quick-start.md) |
| A **developer** understanding the system | [Architecture](architecture.md) · [Tech Stack](tech-stack.md) |
| A **product person / user** | [Features](features.md) · [Gameplay Workflow](gameplay-workflow.md) |
| An **admin** managing answer data | [Admin Dashboard](admin-dashboard.md) |
| **Deploying** to Cloudflare | [Deployment Guide](deployment-guide.md) |
| An **automation agent / AI** | [For Developers](for-developers.md#automation--ai-entry-points) |

## Quick reference

| Doc | What it covers |
|-----|----------------|
| [Quick Start](quick-start.md) | Run locally in under 2 minutes |
| [Architecture](architecture.md) | Repo layout, runtime communication, DO lifecycle |
| [Tech Stack](tech-stack.md) | Stack choices and design principles |
| [Gameplay Workflow](gameplay-workflow.md) | Phase machine, event flow, answer/scoring rules |
| [Event Reference](event-reference.md) | All WebSocket message types (client ↔ server) |
| [Host & Participant Identity](host-and-participant-identity.md) | `TANNIC-FALCON`-style IDs, session dashboard, rejoin for host and participant |
| [Data Persistence](data-persistence.md) | DO storage keys, KV schema, what survives a restart |
| [Deployment Guide](deployment-guide.md) | Cloudflare Pages + backend Worker + Wrangler deploy |
| [Configuration & Environments](configuration.md) | Env vars, local vs prod, nginx explanation, testing preview |
| [Admin Dashboard](admin-dashboard.md) | Manage wine answer suggestions |
