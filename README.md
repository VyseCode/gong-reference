# Gong Reference

A fictional, local-only revenue intelligence workspace for exploring synthetic sales calls, deals, coaching, and deterministic engagement analytics.

## Run locally

1. Copy `.env.example` to `.env.local`.
2. Ensure MongoDB is available at `mongodb://127.0.0.1:27017/gong_ref` (or set `MONGODB_URI`).
3. Run `npm install`, `npm run seed`, then `npm run dev`.
4. Open <http://127.0.0.1:4057>.

## Workflows

- Search synthetic calls by account, rep, outcome, tags, topics, summary, or transcript text; filter by account and rep.
- Inspect fictional speaker turns, generated highlights, metadata, talk-ratio cards, and account context. The timeline is a text-only visual; there is no audio player.
- Save transcript snippets with local tags, link calls to fictional deals, and update deal stage, health, risks, and next step.
- Add coaching notes and 1–5 scorecards for discovery depth, listening, and next-step clarity.
- Explore engagement rollups and an editable, deterministic weighted-pipeline scenario. Stage weights are local configuration, not predictions.

All records are invented and illustrative. This reference does not record or transcribe real calls, accept audio/video uploads, connect to external CRM or email, use personal data, or produce sales predictions. No network integrations are configured. The server binds to loopback by default; do not expose this unauthenticated demo to a public network.

## Data and API

Mongoose models persist calls (including generated transcript turns), snippets, deals, coaching scorecards, and analytics configuration. Thin App Router APIs validate writes with Zod. The seed uses stable keys and `$setOnInsert` upserts only, so rerunning `npm run seed` does not replace local edits.

| Route | Purpose |
| --- | --- |
| `GET /api/calls?q=&account=&owner=` | Search and filter the call library |
| `GET/PATCH /api/calls/:callId` | Inspect a call and its related context; link/unlink a deal |
| `GET/POST /api/snippets` | Read or save local transcript snippets |
| `GET /api/deals`, `PATCH /api/deals/:dealId` | Review and update deal context |
| `GET/POST /api/coaching` | Read or add coaching scorecards |
| `GET/PATCH /api/analytics` | Read engagement rollups or persist the time window and scenario weights |

## Checks

```sh
npm run lint
npm run typecheck
npm run build
npm run seed
npm run smoke:api
npm run smoke:browser
```

`smoke:api` checks the local loopback API and rejects a non-loopback target. `smoke:browser` uses installed Google Chrome and Node's built-in WebSocket/CDP client to exercise the browser workflows and reload persistence.
