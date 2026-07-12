import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE_DIR = path.join(ROOT_DIR, "assets", "source");
const RUNTIME_DIR = path.join(ROOT_DIR, "assets", "runtime");
const MAX_TEXTURE_BYTES = 200 * 1024;

const TEAM_COLORS: Record<"blue" | "red", string> = {
  blue: "#4da6ff",
  red: "#ff6b6b",
};

interface ManifestEntry {
  readonly key: string;
  readonly file: string;
  readonly sizeBytes: number;
}

async function writeRuntimeAsset(
  fileName: string,
  contents: string,
  seenKeys: Map<string, string>,
  manifest: ManifestEntry[],
): Promise<void> {
  const key = fileName.replace(/\.svg$/, "");
  const existing = seenKeys.get(key);
  if (existing !== undefined) {
    throw new Error(`Duplicate asset key "${key}" from ${existing} and ${fileName}`);
  }
  seenKeys.set(key, fileName);

  const outputPath = path.join(RUNTIME_DIR, fileName);
  await writeFile(outputPath, contents, "utf-8");

  const sizeBytes = Buffer.byteLength(contents, "utf-8");
  if (sizeBytes > MAX_TEXTURE_BYTES) {
    console.warn(
      `Oversized texture: ${fileName} is ${sizeBytes} bytes (limit ${MAX_TEXTURE_BYTES})`,
    );
  }

  manifest.push({ key, file: path.posix.join("assets/runtime", fileName), sizeBytes });
}

async function main(): Promise<void> {
  await mkdir(RUNTIME_DIR, { recursive: true });

  const sourceFiles = (await readdir(SOURCE_DIR)).filter((name) => name.endsWith(".svg"));
  const seenKeys = new Map<string, string>();
  const manifest: ManifestEntry[] = [];

  for (const fileName of sourceFiles) {
    const sourcePath = path.join(SOURCE_DIR, fileName);
    const contents = await readFile(sourcePath, "utf-8");

    if (fileName === "courier.svg") {
      for (const team of Object.keys(TEAM_COLORS) as (keyof typeof TEAM_COLORS)[]) {
        const recolored = contents.replace("var(--courier-body-color, #4da6ff)", TEAM_COLORS[team]);
        await writeRuntimeAsset(`courier-${team}.svg`, recolored, seenKeys, manifest);
      }
      continue;
    }

    await writeRuntimeAsset(fileName, contents, seenKeys, manifest);
  }

  const manifestPath = path.join(RUNTIME_DIR, "manifest.json");
  await writeFile(manifestPath, JSON.stringify({ assets: manifest }, null, 2), "utf-8");

  console.log(
    `Built ${manifest.length} runtime assets -> ${path.relative(ROOT_DIR, manifestPath)}`,
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
