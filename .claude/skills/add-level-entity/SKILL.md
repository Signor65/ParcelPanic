---
name: add-level-entity
description: Use to add a new level entity type to Parcel Panic (locker, trolley spawn, crossing button, lift, etc.). Covers the definition, loader support, validation, simulation and rendering integration, tests, and one example entity.
---

# Add a level entity

An entity flows through five layers. Add all of them so the same level data is
loaded identically by server and client.

## Steps

1. **Definition** — add the entity's typed shape in `packages/levels/src/types.ts`
   (and any shared enum in `packages/protocol` if the simulation needs it).
2. **Loader support** — parse the entity in the loader; unknown entity types must
   still be rejected, so add the new type to the allowed set explicitly.
3. **Validation** (`packages/levels/src/validation.ts`) — validate required
   fields, references (e.g. a crossing button must reference an existing
   crossing), and geometry (finite, positive, on reachable ground). Push precise
   `issues` messages with the field path.
4. **Simulation integration** — consume the entity in `packages/simulation`
   through explicit state; keep it deterministic and rendering-independent. No
   Phaser imports.
5. **Rendering integration** — render it from state in `apps/client` (a
   placeholder rectangle/shape is fine). Scenes render state only; no gameplay
   rules in the scene.
6. **Tests** — validator unit tests (valid + each failure mode) under
   `packages/levels`, and simulation tests if it affects gameplay.
7. **Example entity** — add one instance to `levels/main-street.json` (or a test
   fixture) demonstrating it.
8. **Verify:** `pnpm levels:validate`, `pnpm exec vitest run --project levels`,
   then `pnpm format && pnpm lint && pnpm typecheck`, plus
   `pnpm test:simulation` if simulation changed.
9. **Report** files changed, commands run, and the new entity schema.

## Guardrails

- Server and client must load the same collision/entity definitions.
- Keep Main Street the only polished level; do not add new polished levels.
