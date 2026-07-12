---
name: run-eight-client-test
description: Use to run an eight-client (or eight-context) test against a local Parcel Panic room, verifying capacity, team and action assignment, input ownership, synchronized score, disconnect, and reconnect. Saves logs on failure.
---

# Run an eight-client test

Exercise one room with eight participants and confirm the multiplayer contract.
This depends on the multiplayer room (Milestone 4); if it does not yet exist,
report that and stop rather than faking results.

## Steps

1. **Preflight:** `pnpm install`, then `pnpm build` (or ensure dev builds are
   current). Confirm `apps/server` and `apps/client` start.
2. **Start locally:** run `pnpm dev` (client + server in parallel), or start the
   server alone for a fake-client harness.
3. **Run the test:**
   - Programmatic fake clients: `pnpm test:server` (Vitest `server` project /
     `tests/server`), which should connect eight clients to one room.
   - Browser contexts: `pnpm test:e2e` (Playwright, `tests/browser`) opening
     eight contexts.
4. **Verify:**
   - Room capacity is eight; the ninth join is rejected or handled as spectator.
   - Two teams of four; each active player owns exactly one action.
   - A client cannot submit an action it does not own; invalid actions are
     rejected.
   - Scores cannot be submitted directly by clients.
   - The score is synchronized identically across all clients.
   - One client can disconnect and reconnect into the same seat; its held inputs
     are released immediately on disconnect.
5. **On failure:** capture server logs and the failing test output to
   `test-results/` (Playwright already writes there) and summarize the first
   failing assertion. Do not hide failures.
6. **Report:** commands run, pass/fail per check in the list above, and log
   locations for any failure.
