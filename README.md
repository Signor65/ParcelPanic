# Parcel Panic

Eight-player competitive web game: two teams of four players each control one
delivery courier. See [GAME_DESIGN.md](./GAME_DESIGN.md) for the full design
and technical specification, and [CLAUDE.md](./CLAUDE.md) for the development
rules this repository follows.

## Current status

This repository contains the initial **offline vertical slice**:

- Two rectangular courier placeholders, one per team.
- Local keyboard controls only (no networking wired up yet).
  - Blue team: `A` left, `D` right, `W` jump, `S` action.
  - Red team: `←` left, `→` right, `↑` jump, `↓` action.
- A fixed-timestep (60 Hz) deterministic simulation in `packages/simulation`.
- One standard package that can be picked up, gently placed, and delivered.
- One delivery zone per team and a local delivery counter.

`apps/server` and `packages/protocol` compile and boot, but the offline slice
does not yet talk to the server — see [GAME_DESIGN.md](./GAME_DESIGN.md#24-development-milestones)
for the planned milestones.

## Repository layout

```text
apps/client       Phaser + Vite game client (rendering and input only)
apps/server       Node.js + Colyseus server (room networking)
packages/simulation   Deterministic, rendering-independent gameplay rules
packages/protocol     Shared network messages, enums, and state types
packages/levels       Level loading and validation
packages/config       Shared TypeScript/lint configuration
assets/               Source and generated runtime game assets
levels/               Level data (JSON level definitions)
scripts/              Repository automation scripts
tests/                Cross-cutting integration and browser tests
.claude/              Claude Code agents, skills, and settings
```

## Requirements

- Node.js 20+
- pnpm 9+ (`corepack enable` will provide it)

## Getting started

```bash
pnpm install
pnpm dev
```

This starts the Vite dev server for `apps/client` (default `http://localhost:5173`)
and the Colyseus server for `apps/server` (default `http://localhost:2567`) in
parallel. Open the client URL and play locally with both teams on one keyboard.

## Commands

| Command                | Description                               |
| ---------------------- | ----------------------------------------- |
| `pnpm install`         | Install all workspace dependencies        |
| `pnpm dev`             | Run the client and server in watch mode   |
| `pnpm build`           | Build every package and app               |
| `pnpm lint`            | Run ESLint across the repository          |
| `pnpm format`          | Format the repository with Prettier       |
| `pnpm typecheck`       | Type-check every package and app          |
| `pnpm test`            | Run all Vitest unit/integration tests     |
| `pnpm test:simulation` | Run only `packages/simulation` tests      |
| `pnpm test:server`     | Run only `apps/server` tests              |
| `pnpm test:e2e`        | Run Playwright browser tests              |
| `pnpm assets:build`    | Build runtime assets from `assets/source` |
| `pnpm levels:validate` | Validate level JSON under `levels/`       |
| `pnpm simulation:run`  | Run a headless simulation smoke test      |

## Manual playtest checklist

1. `pnpm install && pnpm dev`.
2. Open the client URL in a browser.
3. Confirm both couriers render and respond to their own keys only.
4. Walk the blue courier onto the package and press `S` to pick it up.
5. Press `S` again away from the delivery zone — the package should place gently.
6. Pick the package back up, walk into the blue delivery zone, and press `S` to
   deliver it — the blue score in the scoreboard should increment and the
   package should respawn at the depot.
7. Repeat for the red team using the arrow keys.

## Docker

```bash
docker compose up --build
```

Builds the client as static files and runs one Node server process that
serves them alongside the Colyseus room.
