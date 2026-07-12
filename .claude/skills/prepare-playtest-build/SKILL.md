---
name: prepare-playtest-build
description: Use to prepare a local playtest build of Parcel Panic. Runs all checks, builds the production client and server, validates assets and levels, starts the build locally, runs a smoke test, and produces a playtest checklist and known-issues summary.
---

# Prepare a playtest build

Produce a build a human can play, with honest status. Never hide a failed check.

## Steps

1. **Checks (fail fast):**
   - `pnpm install`
   - `pnpm format:check`
   - `pnpm lint`
   - `pnpm typecheck`
   - `pnpm test` (all Vitest projects)
   - `pnpm test:e2e` (if the browser flow exists)
2. **Validate data:**
   - `pnpm levels:validate`
   - `pnpm assets:build` (duplicate-key and oversized-texture checks)
3. **Build production:**
   - `pnpm build` (client static bundle + server)
4. **Start locally & smoke test:**
   - Start the built server (`node apps/server/dist/main.js`, honouring `PORT`)
     which also serves the client static files, or run `pnpm dev` for a dev
     smoke test.
   - Confirm the client loads, both couriers render and respond to their own
     keys only, and a package can be picked up, placed, and delivered (score
     increments). For multiplayer milestones, run the eight-client smoke path.
5. **Produce output:**
   - Exact startup commands.
   - Test and build results (paste real output; do not summarize away failures).
   - A concise 10-minute manual playtest checklist.
   - A known-issues / unresolved-risks list.
   - Questions to ask playtesters (see GAME_DESIGN.md §29).

## Guardrail

If any check fails, stop and report it. A playtest build is not "ready" until
format, lint, typecheck, tests, build, level validation, and asset validation
all pass.
