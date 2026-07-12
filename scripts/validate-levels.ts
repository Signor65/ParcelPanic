import { readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LevelValidationError } from "@parcel-panic/levels";
import { loadLevelFromFile } from "@parcel-panic/levels/loader";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LEVELS_DIR = path.join(ROOT_DIR, "levels");

async function main(): Promise<void> {
  const fileNames = (await readdir(LEVELS_DIR)).filter((name) => name.endsWith(".json"));

  if (fileNames.length === 0) {
    console.warn(`No level JSON files found in ${path.relative(ROOT_DIR, LEVELS_DIR)}`);
    return;
  }

  let hasError = false;

  for (const fileName of fileNames) {
    const filePath = path.join(LEVELS_DIR, fileName);
    try {
      const level = await loadLevelFromFile(filePath);
      console.log(`OK   ${fileName} (id: ${level.id})`);
    } catch (error) {
      hasError = true;
      if (error instanceof LevelValidationError) {
        console.error(`FAIL ${fileName}: ${error.issues.join("; ")}`);
      } else {
        console.error(`FAIL ${fileName}: ${String(error)}`);
      }
    }
  }

  if (hasError) {
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
