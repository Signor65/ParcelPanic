// Shared helpers for Parcel Panic Claude Code hook scripts.
// Pure Node (no dependencies) so the hooks run identically on Windows, macOS,
// and Linux. Node 20+ is assumed (already required by the repo).
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

export const PNPM = "pnpm";

const IS_WINDOWS = process.platform === "win32";

/** Absolute path to the repository root (this file lives in scripts/claude-hooks). */
export function repoRoot() {
  const here = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(here, "..", "..");
}

/** Read and JSON-parse the hook payload from stdin. Returns {} on empty/invalid. */
export async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

/**
 * Run a command synchronously from the repo root. Never throws.
 *
 * On Windows we must go through the shell: Node refuses to spawn `.cmd`/`.bat`
 * shims (such as `pnpm.cmd`) without `shell: true`. We therefore build a single
 * quoted command string on Windows and pass the array form directly elsewhere.
 */
export function run(cmd, args, opts = {}) {
  let file = cmd;
  let spawnArgs = args;
  let shell = false;

  if (IS_WINDOWS) {
    shell = true;
    const quote = (a) => (/[\s"&|<>^()%]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a);
    file = [cmd, ...args].map(quote).join(" ");
    spawnArgs = undefined;
  }

  const result = spawnSync(file, spawnArgs, {
    cwd: opts.cwd ?? repoRoot(),
    encoding: "utf8",
    windowsHide: true,
    shell,
    ...opts,
  });
  return {
    status: result.error ? 1 : (result.status ?? 1),
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
    error: result.error,
  };
}

/** Repo-relative POSIX-style path for a (possibly absolute) file path. */
export function toRepoRel(filePathRaw) {
  const root = repoRoot();
  const abs = path.isAbsolute(filePathRaw) ? filePathRaw : path.resolve(root, filePathRaw);
  return path.relative(root, abs).split(path.sep).join("/");
}
