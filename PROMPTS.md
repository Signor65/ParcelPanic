# Parcel Panic — Claude Code Prompt Pack

This file contains repository-ready prompts for setting up and building Parcel Panic with Claude Code.

---

## 1. Full Repository Bootstrap Prompt

Use this in an empty repository.

```text
You are setting up a new browser game repository named Parcel Panic.

Read GAME_DESIGN.md and CLAUDE.md first. Treat both files as authoritative.

Create a pnpm TypeScript monorepo with:

- apps/client: Phaser and Vite
- apps/server: Node.js and Colyseus
- packages/simulation: rendering-independent deterministic gameplay
- packages/protocol: shared network messages, enums, and state types
- packages/levels: level loading and validation
- packages/config: shared build and lint configuration
- Vitest for unit and integration tests
- Playwright for browser tests
- ESLint
- Prettier
- TypeScript strict mode
- Docker support for production
- A root README.md

Required root commands:

- pnpm dev
- pnpm build
- pnpm lint
- pnpm format
- pnpm typecheck
- pnpm test
- pnpm test:simulation
- pnpm test:server
- pnpm test:e2e
- pnpm assets:build
- pnpm levels:validate
- pnpm simulation:run

Set up the repository structure described in GAME_DESIGN.md.

Also create:

- .claude/agents
- .claude/skills
- .claude/settings.json
- scripts
- assets/source
- assets/runtime
- assets/manifests
- levels
- tests

Do not build the complete game yet.

Implement only an initial offline vertical slice:

- Two rectangular courier placeholders.
- Four semantic inputs per courier: left, right, jump, and action.
- Blue team local keys: A, D, W, S.
- Red team local keys: Left Arrow, Right Arrow, Up Arrow, Down Arrow.
- Fixed-timestep shared simulation at 60 ticks per second.
- Static AABB collision.
- A simple platform and floor.
- One standard package.
- Action picks up and gently places the package.
- One delivery zone per team.
- Local delivery counters.
- Phaser renders simulation state but contains no gameplay rules.
- No networking integration yet, but apps/server and packages/protocol must compile.

Add deterministic unit tests for:

- Horizontal acceleration.
- Friction.
- Simultaneous left and right braking.
- Jumping.
- Pickup.
- Placement.
- Delivery.

Create simple SVG placeholder assets in assets/source and an asset build script that copies or transforms them into assets/runtime.

At the end:

1. Run install, format, lint, typecheck, build, and tests.
2. Fix all failures.
3. Summarize the architecture.
4. List changed files.
5. List commands run.
6. Report any unresolved issues.

Do not add user accounts, databases, progression, cosmetics, matchmaking, or extra levels.
```

---

## 2. Claude Code Meta-Setup Prompt

Yes, Claude Code can create its own project agents, skills, hook configuration, and supporting files. Run this after `GAME_DESIGN.md` and `CLAUDE.md` exist.

```text
Set up the Claude Code project automation for this repository.

Read GAME_DESIGN.md and CLAUDE.md first.

Create the following project agents under .claude/agents:

1. simulation-reviewer.md
   - Read-only by default.
   - Reviews deterministic simulation, fixed timestep, collisions, state
     transitions, replay determinism, and hot-loop allocations.
   - Must identify missing regression tests.
   - Must not edit rendering or networking code unless explicitly requested.

2. network-reviewer.md
   - Read-only by default.
   - Reviews Colyseus room logic, message validation, control ownership,
     rate limiting, reconnection, synchronized state size, and server authority.
   - Must flag any client-authoritative state.

3. test-engineer.md
   - May edit tests and test utilities.
   - Creates deterministic unit tests, fake-client room tests, Playwright tests,
     replay fixtures, and regression tests.
   - Must reproduce bugs before fixing them.

4. level-validator.md
   - Reviews level JSON or LDtk exports.
   - Validates spawn points, collision layers, delivery zones, traffic paths,
     crossing references, lockers, trolleys, and reachable routes.
   - Must not modify game rules.

5. asset-pipeline-engineer.md
   - Maintains source/runtime asset structure, manifests, SVG placeholders,
     conversion scripts, sprite-sheet metadata, and size validation.
   - Must not modify gameplay rules.

Create the following reusable skills under .claude/skills:

1. implement-simulation-feature
   - Inspect relevant simulation and protocol files.
   - Produce a short plan.
   - Add deterministic tests first where practical.
   - Implement the smallest coherent change.
   - Run format, lint, typecheck, and relevant tests.
   - Report files and commands.

2. review-network-message
   - Review one network message end-to-end.
   - Check schema, validation, ownership, sequencing, rate limiting, server
     handling, state changes, client handling, and tests.

3. add-package-type
   - Add a data-driven package definition.
   - Add package-specific simulation behaviour only when required.
   - Add tests, UI metadata, placeholder asset registration, and manifest data.

4. add-level-entity
   - Add a level entity definition and loader support.
   - Add validation.
   - Add simulation integration.
   - Add rendering integration.
   - Add tests and one example entity.

5. run-eight-client-test
   - Start the local server and client.
   - Run an eight-client or eight-context test.
   - Verify room capacity, team assignment, input ownership, synchronized score,
     disconnect, and reconnect.
   - Save useful logs on failure.

6. prepare-playtest-build
   - Run all checks.
   - Build production client and server.
   - Validate assets and levels.
   - Start the production build locally.
   - Run a smoke test.
   - Produce a concise playtest checklist and known-issues summary.

Create .claude/settings.json with safe project-local hook configuration.

Add hooks or hook scripts for:

- Formatting changed TypeScript files.
- Running simulation tests after changes under packages/simulation.
- Running protocol tests after changes under packages/protocol.
- Running level validation after changes under levels or packages/levels.
- Running asset validation after changes under assets or asset scripts.
- Preventing accidental commits of .env files, secrets, large generated assets,
  and unlicensed assets.

Keep hooks fast. Do not run the complete test suite after every individual file edit.

Create any supporting scripts under scripts/claude-hooks.

Document the created agents, skills, and hooks in .claude/README.md.

Validate all configuration and report:

- Files created.
- What each agent does.
- What each skill does.
- Which hooks run and when.
- Any Claude Code version-specific assumptions.
```

---

## 3. Audit the Generated Claude Setup

Run this after the meta-setup prompt.

```text
Audit the .claude project configuration against GAME_DESIGN.md and CLAUDE.md.

Check:

- Agents have narrow responsibilities.
- Read-only reviewers cannot casually edit production code.
- Skills reference valid repository commands.
- Hooks are fast and do not recursively invoke Claude Code.
- Hook scripts work on Windows, macOS, and Linux where practical.
- Paths and file names are valid.
- No hook can delete files or rewrite unrelated code.
- No secrets or machine-specific absolute paths are present.
- The configuration does not assume files that do not exist.
- The configuration is documented.

Run any safe validation available.

Fix concrete defects, but do not redesign the game or modify gameplay code.

Report the audit findings and changed files.
```

---

## 4. Initial Offline Vertical Slice

Use this when the repository skeleton exists but the first playable prototype does not.

```text
Implement the first offline Parcel Panic vertical slice.

Read GAME_DESIGN.md and CLAUDE.md.

Requirements:

- One browser window.
- Two teams.
- One courier per team.
- Four local keys per team.
- Blue: A, D, W, S.
- Red: Left, Right, Up, Down.
- Left and right accelerate the courier.
- Both left and right together apply strong braking.
- Jump is edge-triggered.
- Add coyote time and jump buffering.
- Action picks up the nearest valid package.
- While carrying, a quick action press gently places the package.
- Add one standard package.
- Add one delivery zone for each team.
- Delivery increments the team counter and respawns the package.
- Use geometric or SVG placeholder assets.
- Use fixed-timestep simulation.
- Put all gameplay rules in packages/simulation.
- Phaser must only render state and collect input.

Add deterministic tests for all required mechanics.

Do not add networking, traffic, throwing, damage, trolleys, modifiers, or final art.

Run format, lint, typecheck, build, and tests.

At the end, give exact local run instructions and a short manual playtest checklist.
```

---

## 5. Add Throwing

```text
Implement package throwing as a vertical simulation feature.

Read GAME_DESIGN.md and CLAUDE.md.

Behaviour:

- While carrying a package, action press begins charging.
- Releasing before 350 ms places the package gently.
- Releasing from 350 ms to 900 ms throws it.
- Charge above 900 ms is capped.
- Throw direction follows courier facing.
- Throw velocity scales deterministically with charge duration.
- A thrown package uses gravity, AABB collision, and limited bounce.
- Visual rotation may be derived from velocity but must not affect collision.
- The client shows a local charge indicator immediately.
- The server or simulation remains authoritative.

Add deterministic tests for:

- Quick placement.
- Minimum throw threshold.
- Maximum charge cap.
- Throw direction.
- Throw velocity.
- Landing state.
- Collision bounce.
- Picking the package up again.

Do not add package damage yet.

Run relevant checks and report changed files.
```

---

## 6. Add Road Traffic

```text
Implement the first deterministic road and traffic system.

Requirements:

- One road with two lanes.
- Each lane follows a server-defined path.
- Add car, van, and slow truck definitions.
- Vehicle schedules are derived from a seeded random generator.
- Vehicles are not physically displaced by couriers.
- A collision applies an impulse to the courier.
- A carried package is dropped on collision.
- The courier is stunned for one second.
- Severe collisions return the courier to the nearest safe pavement marker.
- Add readable warning cues on the client before fast vehicles enter view.
- No permanent death or lives.

Keep traffic simulation in packages/simulation.

Add deterministic tests for:

- Vehicle spawning from a seed.
- Vehicle path progress.
- Courier collision.
- Package drop.
- Stun duration.
- Safe-pavement recovery.
- Replay determinism.

Use placeholder rectangles for vehicles.

Run all relevant checks.
```

---

## 7. Add Pedestrian Crossing

```text
Implement a pedestrian crossing and crossing button.

Behaviour:

1. The action player presses the button while in range.
2. Existing vehicles continue until the crossing is clear.
3. Traffic lights turn red.
4. New vehicles stop before the crossing.
5. The pedestrian crossing is safe for a configurable duration.
6. A warning phase begins.
7. Traffic resumes.

Requirements:

- The action target priority must be deterministic.
- The button has a cooldown.
- The crossing cannot instantly stop a vehicle already inside the crossing.
- The client shows signal state and countdown cues.
- The same level definition is used by client and server.

Add tests for the full crossing state machine and boundary timing.

Do not add multiple crossings yet.
```

---

## 8. Add Fragile Packages and Damage

```text
Add package condition and the fragile cake package.

Requirements:

- Package condition ranges from 0 to 100.
- Damage is based on impact velocity and package fragility.
- Vehicle impacts cause substantial damage.
- Gentle placement should not damage a package.
- Throw impacts may damage a package.
- A package at zero condition becomes destroyed and respawns after a delay.
- A fragile cake has a movement penalty and high condition bonus.
- The client shows condition and a simple visual damage state.
- Delivery records include condition.

Add deterministic tests for damage thresholds, destruction, respawn, and delivery condition scoring.

Keep package definitions data-driven.
```

---

## 9. Add Package Theft and Shoving

```text
Implement direct team interaction.

Package theft:

- Any grounded neutral package may be picked up by either team.
- A package keeps its destination, condition, timer, and damage history.
- A package inside a temporary protected zone cannot be stolen until protection
  expires.

Shove:

- An empty-handed action near the opposing courier performs a short-range shove.
- Shove has a cooldown.
- Shove strength depends on movement speed.
- A sufficiently strong shove may make the opponent drop a package.
- No health, damage, long stun, or repeated stun lock.
- The action targeting priority remains deterministic.

Add simulation tests for theft, protection expiry, shove range, cooldown, impulse,
drop threshold, and anti-stun-lock behaviour.
```

---

## 10. Add the Multiplayer Room

```text
Implement the first networked Parcel Panic room using Colyseus.

Read GAME_DESIGN.md and CLAUDE.md.

Requirements:

- Private room with a six-character room code.
- Eight active players maximum.
- Two teams of four.
- Each active player owns one semantic action.
- Host can start the match when both teams contain four ready players.
- Clients send only input changes.
- Server validates room membership, phase, team, action ownership, sequence, and
  message rate.
- Server runs the authoritative fixed-timestep simulation.
- Synchronize match, courier, package, crossing, vehicle, and score state.
- Use transient events for sound and visual effects.
- Reserve disconnected seats for 30 seconds.
- Release disconnected players’ held inputs immediately.
- Allow reconnection with a token.
- Do not add accounts or a database.

Add integration tests with eight fake clients covering:

- Join.
- Team and action assignment.
- Ready state.
- Start.
- Valid input.
- Invalid action rejection.
- Ninth-player rejection.
- Disconnect.
- Reconnect.
- Score synchronization.

Keep client prediction out of this task.
```

---

## 11. Add Client Prediction and Reconciliation

```text
Implement client prediction for the local team courier.

Requirements:

- Reuse packages/simulation.
- Predict the local team courier.
- Track unacknowledged local input changes.
- Reconcile against authoritative snapshots.
- Reapply unacknowledged inputs.
- Snap large errors.
- Smooth small errors.
- Interpolate the opposing courier.
- Show local input feedback immediately.
- Do not predict authoritative deliveries, package ownership changes, scores, or
  traffic-light state.

Add diagnostics that can be enabled in development:

- Prediction error.
- Snapshot age.
- Input sequence.
- Reconciliation count.
- Current latency estimate.

Add unit tests for reconciliation logic and one browser test under simulated latency.
```

---

## 12. Add Control Rotation and Match Structure

```text
Implement the four-shift match structure.

Requirements:

- Four shifts.
- 90-second configurable shift duration.
- Short results phase between shifts.
- Every player controls each action exactly once.
- Both teams use the same rotation pattern.
- All held inputs are released during rotation.
- Show each player their new action before gameplay resumes.
- Preserve cumulative match score.
- Record shift-level comedy statistics.
- Add sudden-death package handling for a complete tie.

Add tests proving every player receives each control exactly once and that no
input remains stuck across rotations.
```

---

## 13. Asset Pipeline Setup

```text
Implement the first repository asset pipeline.

Requirements:

- Editable sources under assets/source.
- Runtime files under assets/runtime.
- Licence manifest under assets/manifests/licenses.json.
- Runtime manifest generated by scripts/build-assets.ts.
- Support SVG placeholders without requiring proprietary tools.
- Optionally support Aseprite CLI when available.
- The build must work without Aseprite by using existing exported runtime files.
- Reject duplicate asset keys.
- Validate required courier animation names when sprite metadata exists.
- Report oversized textures.
- Do not download or add third-party assets automatically.
- Create placeholder courier, parcel, vehicle, crossing, and destination SVGs.

Add pnpm assets:build and document the workflow.
```

---

## 14. Add a Package Type

Use this reusable prompt after the package system exists.

```text
Add a new package type: [PACKAGE NAME].

Definition:

- Size: [small/medium/large]
- Weight: [value]
- Base delivery value: [value]
- Fragility: [value]
- Movement multiplier: [value]
- Jump multiplier: [value]
- Throwable: [yes/no]
- Special behaviour: [description]

Requirements:

- Keep the package data-driven.
- Do not add package-specific branching to unrelated systems.
- Add deterministic tests for its unique behaviour.
- Add UI metadata.
- Add a placeholder asset and asset-manifest registration.
- Add one level or test fixture demonstrating it.
- Run relevant checks and summarize changed files.
```

---

## 15. Bug-Fix Prompt

```text
Reproduce this bug before fixing it:

[BUG DESCRIPTION]

Process:

1. Inspect the relevant simulation, protocol, server, and client code.
2. Add the smallest failing deterministic or integration test that demonstrates
   the defect.
3. Identify the root cause.
4. Make the smallest coherent fix.
5. Do not weaken existing assertions.
6. Run relevant tests plus type checking.
7. Report the root cause, changed files, test added, and commands run.

Do not refactor unrelated code.
```

---

## 16. Architecture Review Prompt

```text
Review the current Parcel Panic implementation against GAME_DESIGN.md and
CLAUDE.md.

Do not edit files initially.

Assess:

- Separation between simulation and Phaser.
- Server authority.
- Determinism.
- Input validation.
- Colyseus state size.
- Reconnection behaviour.
- Prediction boundaries.
- Package state transitions.
- Collision simplicity.
- Level-data sharing.
- Test coverage.
- Asset pipeline.
- Scope creep.

Return findings ranked as:

- Critical
- High
- Medium
- Low

For each finding, include:

- Exact files.
- Why it matters.
- Smallest recommended correction.
- Required regression test.

After presenting the findings, wait for an explicit instruction before making
large architectural changes.
```

---

## 17. Eight-Player Playtest Build Prompt

```text
Prepare a local eight-player playtest build.

Requirements:

- Run format, lint, typecheck, unit tests, integration tests, and build.
- Validate assets and levels.
- Start the production server and client locally.
- Run an eight-client smoke test.
- Verify room creation and room-code joining.
- Verify two teams of four.
- Verify one action per player.
- Verify match start.
- Verify score synchronization.
- Verify disconnect and reconnect.
- Verify one complete package delivery.
- Capture concise logs on failure.
- Do not hide failed checks.

Produce:

- Exact startup commands.
- Test results.
- Known issues.
- A ten-minute manual playtest checklist.
- Questions to ask playtesters.
```

---

## 18. Recommended Starting Sequence

Run prompts in this order:

1. Full Repository Bootstrap Prompt.
2. Claude Code Meta-Setup Prompt.
3. Audit the Generated Claude Setup.
4. Initial Offline Vertical Slice.
5. Add Throwing.
6. Add Road Traffic.
7. Add Pedestrian Crossing.
8. Add Fragile Packages and Damage.
9. Add Package Theft and Shoving.
10. Playtest locally.
11. Add the Multiplayer Room.
12. Add Client Prediction and Reconciliation.
13. Add Control Rotation and Match Structure.
14. Asset Pipeline Setup.
15. Eight-Player Playtest Build.

Do not issue several major prompts simultaneously. Let Claude Code complete and validate one vertical slice before starting the next.
