import { readFile } from "node:fs/promises";
import type { LevelDefinition } from "./types.js";
import { validateLevelDefinition } from "./validation.js";

export function parseLevelDefinition(jsonText: string): LevelDefinition {
  const data: unknown = JSON.parse(jsonText);
  return validateLevelDefinition(data);
}

export async function loadLevelFromFile(filePath: string): Promise<LevelDefinition> {
  const jsonText = await readFile(filePath, "utf-8");
  return parseLevelDefinition(jsonText);
}
