import type { LevelDefinition, LevelDeliveryZone, LevelPoint, LevelRect } from "./types.js";

export class LevelValidationError extends Error {
  constructor(
    message: string,
    public readonly issues: readonly string[],
  ) {
    super(message);
    this.name = "LevelValidationError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function validateRect(value: unknown, path: string, issues: string[]): LevelRect | null {
  if (!isRecord(value)) {
    issues.push(`${path} must be an object`);
    return null;
  }
  const { x, y, width, height } = value;
  if (
    !isFiniteNumber(x) ||
    !isFiniteNumber(y) ||
    !isFiniteNumber(width) ||
    !isFiniteNumber(height)
  ) {
    issues.push(`${path} must contain finite numeric x, y, width, height`);
    return null;
  }
  if (width <= 0 || height <= 0) {
    issues.push(`${path} must have positive width and height`);
    return null;
  }
  return { x, y, width, height };
}

function validatePoint(value: unknown, path: string, issues: string[]): LevelPoint | null {
  if (!isRecord(value)) {
    issues.push(`${path} must be an object`);
    return null;
  }
  const { x, y } = value;
  if (!isFiniteNumber(x) || !isFiniteNumber(y)) {
    issues.push(`${path} must contain finite numeric x and y`);
    return null;
  }
  return { x, y };
}

function validateDeliveryZone(
  value: unknown,
  path: string,
  issues: string[],
): LevelDeliveryZone | null {
  if (!isRecord(value)) {
    issues.push(`${path} must be an object`);
    return null;
  }
  const { teamId, rect } = value;
  if (teamId !== "blue" && teamId !== "red") {
    issues.push(`${path}.teamId must be "blue" or "red"`);
    return null;
  }
  const validatedRect = validateRect(rect, `${path}.rect`, issues);
  if (validatedRect === null) return null;
  return { teamId, rect: validatedRect };
}

export function validateLevelDefinition(data: unknown): LevelDefinition {
  const issues: string[] = [];

  if (!isRecord(data)) {
    throw new LevelValidationError("Level definition must be an object", [
      "root must be an object",
    ]);
  }

  const id = typeof data.id === "string" && data.id.length > 0 ? data.id : null;
  if (id === null) {
    issues.push("id must be a non-empty string");
  }

  const staticRectsRaw = Array.isArray(data.staticRects) ? data.staticRects : null;
  if (staticRectsRaw === null) {
    issues.push("staticRects must be an array");
  }
  const staticRects =
    staticRectsRaw?.map((rect, index) => validateRect(rect, `staticRects[${index}]`, issues)) ?? [];

  const spawnPointsRaw = isRecord(data.spawnPoints) ? data.spawnPoints : null;
  if (spawnPointsRaw === null) {
    issues.push("spawnPoints must be an object with blue and red points");
  }
  const bluePoint = spawnPointsRaw
    ? validatePoint(spawnPointsRaw.blue, "spawnPoints.blue", issues)
    : null;
  const redPoint = spawnPointsRaw
    ? validatePoint(spawnPointsRaw.red, "spawnPoints.red", issues)
    : null;

  const deliveryZonesRaw = Array.isArray(data.deliveryZones) ? data.deliveryZones : null;
  if (deliveryZonesRaw === null) {
    issues.push("deliveryZones must be an array");
  }
  const deliveryZones =
    deliveryZonesRaw?.map((zone, index) =>
      validateDeliveryZone(zone, `deliveryZones[${index}]`, issues),
    ) ?? [];

  const teamIds: readonly ("blue" | "red")[] = ["blue", "red"];
  for (const teamId of teamIds) {
    if (!deliveryZones.some((zone) => zone?.teamId === teamId)) {
      issues.push(`deliveryZones must include at least one zone for team "${teamId}"`);
    }
  }

  const depotPosition = validatePoint(data.depotPosition, "depotPosition", issues);

  if (
    issues.length > 0 ||
    id === null ||
    bluePoint === null ||
    redPoint === null ||
    depotPosition === null ||
    staticRects.some((rect) => rect === null) ||
    deliveryZones.some((zone) => zone === null)
  ) {
    throw new LevelValidationError(`Level definition is invalid: ${issues.join("; ")}`, issues);
  }

  return {
    id,
    staticRects: staticRects as LevelRect[],
    spawnPoints: { blue: bluePoint, red: redPoint },
    deliveryZones: deliveryZones as LevelDeliveryZone[],
    depotPosition,
  };
}
