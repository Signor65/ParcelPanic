---
name: implement-simulation-feature
description: Use when adding or changing a gameplay rule in packages/simulation (movement, collision, package/courier state, delivery, damage, throwing, etc.). Enforces test-first, smallest-coherent-change, and the full format/lint/typecheck/test loop.
---

# Implement a simulation feature

Vertical, testable changes to the deterministic simulation only. Keep gameplay
rules out of Phaser scenes and out of the server; they live in
`packages/simulation`.

## Steps

1. **Inspect first.** Read the relevant files in `packages/simulation/src`
   (`GameSimulation.ts`, `CourierSimulation.ts`, `PackageSimulation.ts`,
   `collision/`, `constants.ts`) and the types in `packages/protocol/src`. Note
   existing tests in `packages/simulation/src/__tests__`.
2. **Write a short plan** (3-8 lines): the behaviour, the state it touches, the
   constants involved, and the tests you will add. Confirm it does not require
   rendering or networking changes; if it does, stop and report the conflict.
3. **Tests first where practical.** Add deterministic Vitest cases that fail for
   the right reason before implementing. Cover the boundary conditions, not just
   the happy path. Use a seeded PRNG for any randomness; never `Math.random()`.
4. **Implement the smallest coherent change.** Prefer pure functions and
   `readonly` data. Resolve movement per axis. Keep hot loops allocation-light.
   Reuse `constants.ts`; do not duplicate constants across packages.
5. **Verify:**
   - `pnpm format`
   - `pnpm lint`
   - `pnpm typecheck`
   - `pnpm test:simulation` (and `pnpm exec vitest run --project protocol` if
     protocol types changed)
6. **Report:** behaviour implemented, files changed, commands run with results,
   tests added, and any follow-up or unresolved risk.

## Guardrails

- No `any`; exhaustive switches over unions/enums.
- Every bug fix gets a regression test.
- Do not weaken existing assertions. Do not expand scope beyond the feature.
