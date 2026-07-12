---
name: add-package-type
description: Use to add a new data-driven package type to Parcel Panic (standard box, heavy crate, fragile cake, envelope, etc.). Keeps definitions data-driven, adds behaviour only when required, and wires tests, UI metadata, a placeholder asset, and manifest data.
---

# Add a package type

Package types are DATA FIRST. Add a definition and only add code when a genuinely
new behaviour is required. Do not scatter package-specific `if` branches through
unrelated systems.

## Definition

Follow the `PackageDefinition` shape from GAME_DESIGN.md §6:
`id`, `displayName`, `size`, `weight`, `baseDeliveryValue`, `fragility`,
`movementSpeedMultiplier`, `jumpMultiplier`, `canBeThrown`, and optional
`specialBehaviour`.

## Steps

1. **Inspect** the existing package definitions and `PackageSimulation.ts` /
   `GameSimulation.ts` to see how definitions are consumed.
2. **Add the definition** to the data-driven registry with tuned numeric values.
3. **Add behaviour only if required.** If the type is fully expressed by its
   numbers (speed/jump/value/fragility/throwable), add no new code. If it needs
   unique behaviour (e.g. timer, weight shift), implement it behind the
   `specialBehaviour` hook, not as inline special-casing elsewhere.
4. **Tests** — deterministic Vitest coverage for the type's distinctive
   behaviour (movement/jump multipliers applied, throwability, damage/fragility
   thresholds, any special behaviour).
5. **UI metadata** — destination/condition/warning display data, using icons and
   labels, not colour alone.
6. **Placeholder asset** — add an SVG under `assets/source`, register it, and run
   `pnpm assets:build`; record any third-party asset in
   `assets/manifests/licenses.json` (none needed for original placeholders).
7. **Example fixture** — add one level or test fixture that spawns the new type.
8. **Verify:** `pnpm format && pnpm lint && pnpm typecheck && pnpm test:simulation`
   and `pnpm assets:build`.
9. **Report** files changed, commands run, and the new definition's values.
