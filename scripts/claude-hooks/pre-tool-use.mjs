// PreToolUse hook (Bash): block `git commit` when the staged set contains files
// that must never be committed — environment/secret files, oversized generated
// assets, or third-party binary assets not recorded in the license manifest.
//
// Only acts on `git commit`; at that point files are already staged, so the
// staged list is exactly what would be committed. Exit 2 blocks the command and
// shows the reason to Claude; exit 0 allows it.
import fs from "node:fs";
import path from "node:path";
import { readStdin, repoRoot, run } from "./_util.mjs";

const payload = await readStdin();
if ((payload.tool_name ?? "") !== "Bash") process.exit(0);

const command = payload.tool_input?.command ?? "";
if (!/\bgit\s+commit\b/.test(command)) process.exit(0);

const root = repoRoot();

const staged = run("git", ["diff", "--cached", "--name-only", "-z"], { cwd: root });
if (staged.status !== 0) process.exit(0); // not a git repo / unexpected: don't block
const files = staged.stdout
  .split("\0")
  .map((s) => s.trim())
  .filter(Boolean);
if (files.length === 0) process.exit(0);

// Assets recorded in the license manifest are allowed.
const licensed = new Set();
try {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(root, "assets/manifests/licenses.json"), "utf8"),
  );
  for (const entry of Array.isArray(manifest) ? manifest : []) {
    for (const f of entry.files ?? []) licensed.add(String(f).replace(/\\/g, "/"));
  }
} catch {
  // No/invalid manifest: treat all binary assets as unlicensed (fail closed).
}

const ENV_RE = /(^|\/)\.env(\.[^/]+)?$/;
const ENV_ALLOW_RE = /\.env\.(example|sample|template)$/;
const SECRET_RE =
  /(^|\/)(id_rsa|id_dsa|id_ecdsa|id_ed25519)$|\.(pem|key|pfx|p12|keystore)$|(^|\/)(secrets?|credentials|service-account)\.json$/i;
const MEDIA_RE = /\.(png|jpe?g|gif|webp|bmp|mp3|wav|ogg|flac|aseprite|ase|ttf|otf|woff2?)$/i;
const MAX_ASSET_BYTES = 5 * 1024 * 1024;

const problems = [];
for (const file of files) {
  const norm = file.replace(/\\/g, "/");

  if (ENV_RE.test(norm) && !ENV_ALLOW_RE.test(norm)) {
    problems.push(`${norm} — environment file (may contain secrets)`);
    continue;
  }
  if (SECRET_RE.test(norm)) {
    problems.push(`${norm} — looks like a credential/secret file`);
    continue;
  }

  let size = 0;
  try {
    size = fs.statSync(path.join(root, norm)).size;
  } catch {
    // deletions / renames: nothing on disk to size — skip size/asset checks
    continue;
  }

  if (size > MAX_ASSET_BYTES) {
    problems.push(
      `${norm} — ${(size / 1048576).toFixed(1)} MB exceeds the 5 MB generated-asset limit`,
    );
    continue;
  }
  if (MEDIA_RE.test(norm) && norm.startsWith("assets/") && !licensed.has(norm)) {
    problems.push(`${norm} — binary asset not recorded in assets/manifests/licenses.json`);
  }
}

if (problems.length > 0) {
  process.stderr.write(
    "Blocked `git commit`: the following staged files are not allowed to be committed:\n" +
      problems.map((p) => `  - ${p}`).join("\n") +
      "\n\nUnstage them with `git restore --staged <file>` (and add them to .gitignore)," +
      "\nor record third-party assets in assets/manifests/licenses.json, then commit again.\n",
  );
  process.exit(2);
}
process.exit(0);
