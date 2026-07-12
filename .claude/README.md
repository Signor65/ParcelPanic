# Claude Code project automation

This folder configures Claude Code for the Parcel Panic repository: focused
review/build **agents**, reusable **skills**, and safety/quality **hooks**. It
exists so work stays vertical and testable and so the architecture rules in
[`../CLAUDE.md`](../CLAUDE.md) and [`../GAME_DESIGN.md`](../GAME_DESIGN.md) are
enforced cheaply and automatically.

## Layout

```text
.claude/
├── agents/            One Markdown file per subagent (frontmatter + prompt)
├── skills/            One folder per skill, each with a SKILL.md
├── settings.json      Shared, committed settings (hooks live here)
├── settings.local.json  Personal, git-ignored overrides (permissions)
└── README.md          This file
scripts/claude-hooks/  Node hook scripts invoked by settings.json
```

## Agents (`.claude/agents`)

Invoke with the Task tool (e.g. "use the simulation-reviewer agent"). Each agent
has a narrow responsibility and a deliberately restricted tool set.

| Agent                     | Tools                               | Responsibility                                                                                                                                                                                                                       |
| ------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `simulation-reviewer`     | Read, Grep, Glob (read-only)        | Reviews `packages/simulation`: determinism, 60 Hz fixed timestep, axis-resolved AABB collision, package/courier state machines, hot-loop allocations. Lists missing regression tests. Won't touch rendering/networking unless asked. |
| `network-reviewer`        | Read, Grep, Glob (read-only)        | Reviews `apps/server` + `packages/protocol`: message validation, control ownership, rate limiting, sequencing, reconnection, synchronized-state size, server authority. Flags any client-authoritative state as Critical.            |
| `test-engineer`           | Read, Grep, Glob, Edit, Write, Bash | Writes/maintains deterministic unit tests, fake-client room tests, Playwright tests, and replay fixtures. Reproduces a bug with a failing test before any fix. Edits tests/utilities only.                                           |
| `level-validator`         | Read, Grep, Glob, Bash              | Validates level JSON/LDtk: spawns, collision layers, delivery zones, traffic paths, crossing references, lockers, trolleys, route reachability. Does not modify gameplay rules.                                                      |
| `asset-pipeline-engineer` | Read, Grep, Glob, Edit, Write, Bash | Maintains `assets/source`, `assets/runtime`, manifests, SVG placeholders, `scripts/build-assets.ts`, sprite metadata, and size/license validation. Does not modify gameplay rules.                                                   |

Read-only reviewers are constrained **structurally** — they have no Edit/Write
tools, so they cannot casually change production code.

## Skills (`.claude/skills`)

Invoke with `/<skill-name>` or by matching the description. Each is a procedure,
not a one-off answer.

| Skill                          | Use it to…                                                                                                                                               |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `implement-simulation-feature` | Add/change a gameplay rule in `packages/simulation` test-first, smallest coherent change, then format/lint/typecheck/test.                               |
| `review-network-message`       | Trace one network message end-to-end: schema → ownership/validation → sequencing → rate limit → server handling/state → client apply → tests.            |
| `add-package-type`             | Add a data-driven `PackageDefinition`, behaviour only if required, plus tests, UI metadata, a placeholder asset, and manifest data.                      |
| `add-level-entity`             | Add a level entity across definition, loader, validation, simulation, rendering, tests, and one example instance.                                        |
| `run-eight-client-test`        | Run an eight-client/context test against a local room; verify capacity, assignment, ownership, synced score, disconnect/reconnect; save logs on failure. |
| `prepare-playtest-build`       | Run all checks, build production client+server, validate assets/levels, smoke test, and produce a playtest checklist + known issues.                     |

## Hooks (`.claude/settings.json` → `scripts/claude-hooks`)

Hooks are small Node scripts (no dependencies) so they behave the same on
Windows, macOS, and Linux. They read the hook payload as JSON on stdin.

### PostToolUse — after `Edit` / `Write` / `MultiEdit`

Runs `node scripts/claude-hooks/post-tool-use.mjs` (timeout 180 s). Based on the
changed file's path it does **at most one** scoped check — never the full suite:

| Changed path                             | Action                                                   |
| ---------------------------------------- | -------------------------------------------------------- |
| any `*.ts/.tsx/.js/.mjs/.cjs/.jsx`       | `prettier --write <that file>`                           |
| `packages/simulation/**/*.ts`            | `vitest run --project simulation`                        |
| `packages/protocol/**/*.ts`              | `vitest run --project protocol`                          |
| `levels/**` or `packages/levels/**`      | `pnpm levels:validate`                                   |
| `assets/**` or `scripts/build-assets.ts` | `pnpm assets:build` (dup-key + oversized-texture checks) |

Files under `node_modules`, `dist`, `build`, `coverage`, and paths outside the
repo are skipped. Formatting always runs for code files; the scoped test/
validation runs in addition. On failure the hook exits 2 and the command output
is surfaced to Claude; on success it is silent.

### PreToolUse — before `Bash`

Runs `node scripts/claude-hooks/pre-tool-use.mjs` (timeout 20 s). It only acts on
commands containing `git commit`; everything else passes through. When
committing, it inspects the **staged** files and blocks (exit 2) if any is:

- an environment file — `.env`, `.env.*` (except `.env.example/.sample/.template`);
- a credential/secret — `*.pem/.key/.pfx/.p12/.keystore`, `id_rsa`/`id_ed25519`/…,
  or `secrets.json`/`credentials.json`/`service-account.json`;
- an oversized generated asset — any staged file larger than 5 MB;
- an unlicensed asset — a staged binary media/font/aseprite file under `assets/`
  that is not listed in `assets/manifests/licenses.json`.

The message tells you to unstage the file or record the asset's license, then
commit again. Deleted/renamed files are ignored for size/asset checks.

### Design choices

- **Fast by construction.** The full suite never runs on a single edit; only the
  narrowest relevant project/validator does. Formatting is single-file.
- **Non-recursive.** Hooks never invoke Claude Code, so they can't loop.
- **Fail closed on assets.** If the license manifest is missing/invalid, binary
  assets are treated as unlicensed.

## Version-specific assumptions

- **Claude Code hooks API**: uses `hooks.PreToolUse` / `hooks.PostToolUse` with a
  `matcher` on tool names and `{ "type": "command", "command": ..., "timeout": N }`
  entries (`timeout` in seconds). Payload is JSON on stdin with `tool_name` and
  `tool_input` (`file_path` for edits, `command` for Bash). A hook exit code of
  `2` blocks the action and its stderr is surfaced to Claude as feedback.
- **Working directory**: hook commands are run from the repository root, so the
  relative `node scripts/claude-hooks/*.mjs` paths resolve. The scripts also
  self-locate the repo root via `import.meta.url`, so spawned subcommands run
  from the right place regardless.
- **Agents**: Markdown with YAML frontmatter `name`, `description`, `tools`
  (comma-separated). `model` is omitted so agents inherit the session model.
- **Skills**: `.claude/skills/<name>/SKILL.md` with `name` + `description`
  frontmatter.
- **Runtime**: Node 20+ and `pnpm` on `PATH`. On Windows the hook runner uses a
  shell to launch the `pnpm.cmd` shim (Node cannot spawn `.cmd` files directly),
  with arguments quoted; on macOS/Linux it spawns without a shell.
