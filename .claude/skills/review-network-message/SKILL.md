---
name: review-network-message
description: Use to review a single network message end-to-end (client send → server validate → state change → client apply). Checks schema, ownership, validation, sequencing, rate limiting, server authority, and test coverage for that one message.
---

# Review a network message end-to-end

Pick exactly one message (e.g. `InputChangedMessage`) and trace its whole path.
Report findings; do not make large changes without being asked.

## Checklist

1. **Schema** — the message type is defined in `packages/protocol` and shared by
   client and server. Fields are minimal and typed; no `any`.
2. **Client send** — the client only sends semantic intentions. Confirm it never
   sends position, velocity, damage, condition, delivery success, score, timers,
   or control assignment.
3. **Server validation** — on receive, the server checks: sender is in the room;
   match phase accepts this message; sender owns the action/resource; payload
   shape and ranges are valid. A client assigned one action cannot submit
   another.
4. **Sequencing** — sequence numbers are used to reject duplicated/out-of-order
   input where appropriate; client timestamps are never trusted for scoring or
   authoritative timing.
5. **Rate limiting** — the message is rate-limited per sender.
6. **Server handling & state change** — the handler mutates only authoritative
   state, and only durable, render-relevant state is synchronized. Transient
   effects use one-off messages, not schema state.
7. **Client apply** — the client applies the resulting authoritative state
   (interpolation/reconciliation as applicable) and shows immediate local input
   feedback without asserting world truth before the server confirms.
8. **Tests** — a fake-client room test exercises the valid path and at least one
   rejection path (wrong owner / wrong phase / malformed / over rate limit).

## Output

Per stage: OK or a finding with exact file+line, why it matters, the smallest
fix, and the test that should guard it. Flag any client-authoritative state as
Critical.
