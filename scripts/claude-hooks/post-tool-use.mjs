// PostToolUse hook: after Edit/Write/MultiEdit, format the changed file and run
// ONE scoped check based on where the file lives. Deliberately never runs the
// full test suite — only the narrowest relevant Vitest project or validator.
//
// Exit 0: nothing to do or all checks passed.
// Exit 2: a check failed; stderr is surfaced to Claude as actionable feedback.
import { readStdin, run, toRepoRel, PNPM } from "./_util.mjs";

const payload = await readStdin();
const input = payload.tool_input ?? {};
const filePathRaw = input.file_path ?? input.filePath ?? input.path ?? "";
if (!filePathRaw) process.exit(0);

const rel = toRepoRel(filePathRaw);

// Ignore files outside the repo and generated/vendored trees.
if (rel.startsWith("..")) process.exit(0);
if (/(^|\/)(node_modules|dist|build|coverage)(\/|$)/.test(rel)) process.exit(0);

const failures = [];

// 1) Always format changed source files (single file — fast).
if (/\.(ts|tsx|mts|cts|js|mjs|cjs|jsx)$/.test(rel)) {
  const fmt = run(PNPM, ["exec", "prettier", "--write", rel]);
  if (fmt.status !== 0) {
    failures.push(`prettier failed for ${rel}:\n${fmt.stderr || fmt.stdout}`);
  }
}

// 2) One scoped check, chosen by path. Keep this list mutually exclusive.
let check = null;
if (rel.startsWith("packages/simulation/") && rel.endsWith(".ts")) {
  check = {
    label: "simulation tests",
    cmd: [PNPM, ["exec", "vitest", "run", "--project", "simulation"]],
  };
} else if (rel.startsWith("packages/protocol/") && rel.endsWith(".ts")) {
  check = {
    label: "protocol tests",
    cmd: [PNPM, ["exec", "vitest", "run", "--project", "protocol"]],
  };
} else if (rel.startsWith("levels/") || rel.startsWith("packages/levels/")) {
  check = { label: "level validation", cmd: [PNPM, ["levels:validate"]] };
} else if (rel.startsWith("assets/") || rel === "scripts/build-assets.ts") {
  check = { label: "asset build/validation", cmd: [PNPM, ["assets:build"]] };
}

if (check) {
  const res = run(check.cmd[0], check.cmd[1]);
  if (res.status !== 0) {
    failures.push(`${check.label} failed after editing ${rel}:\n${res.stdout}\n${res.stderr}`);
  }
}

if (failures.length > 0) {
  process.stderr.write(failures.join("\n\n").trim() + "\n");
  process.exit(2);
}
process.exit(0);
