# Parcel Panic Development Rules

## Project Objective

Build an eight-player competitive web game where two teams of four control two couriers. Each player owns one semantic input: left, right, jump, or action.

The initial objective is a stable, fun Main Street vertical slice. Do not expand scope until the core local and multiplayer loops are proven.

## Architecture

- This is a `pnpm` TypeScript monorepo.
- Gameplay rules belong in `packages/simulation`.
- Shared message contracts and synchronized state types belong in `packages/protocol`.
- Level loading and validation belong in `packages/levels`.
- Phaser scenes render game state and collect local input.
- Phaser scenes must not contain authoritative gameplay rules.
- The server is authoritative.
- Clients send semantic input changes, never positions, damage, scores, delivery completion, timers, or control assignments.
- Simulation logic must be rendering-independent and runnable in Node.js tests.
- Use a fixed-timestep simulation.
- Use a seeded pseudo-random number generator for gameplay-affecting randomness.
- Avoid duplicated constants between client and server.
- Avoid adding dependencies without documenting why they are required.

## Repository Layout

```text
apps/client
apps/server
packages/simulation
packages/protocol
packages/levels
packages/config
assets/source
assets/runtime
assets/manifests
levels
scripts
tests
.claude/agents
.claude/skills
```

## Commands

Keep these commands working:

```bash
pnpm install
pnpm dev
pnpm build
pnpm lint
pnpm format
pnpm typecheck
pnpm test
pnpm test:simulation
pnpm test:server
pnpm test:e2e
pnpm assets:build
pnpm levels:validate
pnpm simulation:run
```

## TypeScript

- Enable strict mode.
- Do not use `any`.
- Prefer discriminated unions for lifecycle state.
- Prefer readonly data where mutation is unnecessary.
- Validate data at external boundaries.
- Use exhaustive `switch` statements for enums and discriminated unions.
- Keep functions small and focused.
- Avoid inheritance unless there is a clear polymorphic requirement.
- Prefer explicit names over abbreviations.
- Do not suppress TypeScript or lint errors without documenting the reason.

## Simulation

- Target 60 simulation ticks per second.
- Use an accumulator-based fixed timestep.
- Place all gameplay-affecting movement and collision rules in `packages/simulation`.
- Resolve movement by axis.
- Use simple AABB or capsule-like collision.
- Avoid full rigid-body physics.
- Carried packages attach to a fixed anchor.
- Thrown packages use simple velocity, gravity, collision, and limited bounce.
- Visual rotation must not affect collision geometry.
- All simulation state transitions require deterministic tests.
- Every gameplay bug fix requires a regression test.
- Avoid allocation inside hot update loops where practical.

## Networking

- Use Colyseus rooms.
- One room contains one match.
- Maximum active players: eight.
- Optional spectators may be added later.
- Validate every incoming message.
- Verify the sender owns the submitted action.
- Rate-limit input messages.
- Reject out-of-order or duplicated input sequences where appropriate.
- Never trust client timestamps for scoring or authoritative timing.
- Synchronize durable state.
- Use transient messages for effects such as sounds, particles, screen shake, and notifications.
- Keep synchronized state small.
- Use approximately 20 network patches per second initially.
- Preserve reconnectable seats for approximately 30 seconds.
- Release all held inputs immediately when a player disconnects.

## Input Model

Each player owns exactly one action:

```ts
type InputAction = "left" | "right" | "jump" | "action";
```

- Left and right are held actions.
- Jump is edge-triggered.
- Action supports press, hold, and release.
- Both left and right together act as strong braking.
- The server maps four player inputs into one team input state.
- Clients cannot submit actions they do not own.

## Gameplay Scope

Build in this order:

1. Two local shared-control couriers.
2. One standard package.
3. Pickup, placement, throwing, and delivery.
4. One road and deterministic traffic.
5. Pedestrian crossing.
6. Package damage and fragile package.
7. Package stealing and basic shove.
8. Trolley.
9. Main Street level.
10. Multiplayer room.
11. Prediction and reconciliation.
12. Four-shift match structure.
13. Control rotation.
14. Modifiers and polish.

Do not implement before the core match is stable:

- User accounts.
- Persistent progression.
- Ranked matchmaking.
- Cosmetic shops.
- Mobile controls.
- Voice chat.
- Procedural generation.
- Multiple polished levels.
- Full rigid-body physics.
- Complex NPC AI.
- User-generated content.

## UI

- Use Phaser for the gameplay canvas.
- Use HTML and CSS for lobby, menus, and form-heavy overlays.
- Always show the local player’s assigned action.
- Show local input feedback immediately.
- Do not rely only on colour for team or destination identification.
- Support reduced camera shake and screen flash options.
- Keep in-match scoring simple: deliveries first.

## Assets

- Begin with geometric placeholders and SVG assets.
- Keep editable sources under `assets/source`.
- Keep generated runtime assets under `assets/runtime`.
- Maintain `assets/manifests/licenses.json`.
- Do not commit unlicensed third-party assets.
- Generate a runtime asset manifest.
- Reject duplicate asset keys.
- Report oversized textures during the asset build.
- Do not require final art for simulation or networking work.

## Levels

- Use LDtk or a compatible JSON-based level format.
- The server and client must load the same collision and entity definitions.
- Validate required entity identifiers.
- Validate spawn points.
- Validate delivery zones.
- Validate traffic paths.
- Validate crossing-button references.
- Reject unknown entity types.
- Keep Main Street as the only polished level until the first complete match is stable.

## Testing

Every task must run the relevant checks.

### Unit tests

Required coverage includes:

- Acceleration and friction.
- Simultaneous left and right.
- Jump buffering and coyote time.
- Pickup targeting priority.
- Place versus throw behaviour.
- Package state transitions.
- Package damage.
- Vehicle collisions.
- Delivery validation.
- Package theft.
- Shove cooldowns.
- Control rotation.
- Score tie-breakers.
- Reconnection seat reservation.

### Integration tests

- Connect eight fake clients to one room.
- Verify the ninth player is rejected or handled as a spectator.
- Verify each active player owns one action.
- Verify invalid action submissions are rejected.
- Verify scores cannot be submitted directly.
- Verify control rotation.
- Verify reconnection.

### Browser tests

Use Playwright for:

- Lobby creation.
- Room-code joining.
- Eight browser contexts.
- Match start.
- Input submission.
- Shared score visibility.
- Reconnection.
- Completing a delivery.

### Determinism

- Replay tests must use a match seed and tick-indexed inputs.
- The same replay must produce the same final state hash.
- Do not use `Math.random()` in gameplay simulation.

## Completion Requirements

Before considering a task complete:

1. Review the current architecture before editing.
2. Make the smallest coherent change.
3. Add or update tests.
4. Run formatting.
5. Run lint.
6. Run type checking.
7. Run relevant unit and integration tests.
8. Report changed files.
9. Report commands run.
10. Report unresolved risks or follow-up work.

Do not claim checks passed unless they were actually run successfully.

## Git Discipline

- Keep commits narrow and descriptive.
- Do not mix refactors with unrelated features.
- Do not reformat unrelated files.
- Do not overwrite user changes.
- Do not force-push.
- Do not commit secrets, generated credentials, or local environment files.
- Prefer a failing test before a bug fix.

## Claude Code Working Style

- Use plan mode before large architectural changes.
- Inspect relevant files before proposing changes.
- Delegate focused review work to project agents.
- Avoid repeatedly scanning the whole repository.
- Keep implementation prompts vertical and testable.
- Stop and report when requirements conflict with this file.
- Do not silently weaken tests to make a task pass.
