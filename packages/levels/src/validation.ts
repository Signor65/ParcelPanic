import type {
  LevelCrossing,
  LevelDefinition,
  LevelDeliveryZone,
  LevelPoint,
  LevelRect,
  LevelTrafficLane,
} from "./types.js";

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

function validateTrafficLane(
  value: unknown,
  path: string,
  issues: string[],
): LevelTrafficLane | null {
  if (!isRecord(value)) {
    issues.push(`${path} must be an object`);
    return null;
  }
  const { id, path: lanePath, minSpawnIntervalTicks, maxSpawnIntervalTicks } = value;
  if (typeof id !== "string" || id.length === 0) {
    issues.push(`${path}.id must be a non-empty string`);
    return null;
  }
  if (!Array.isArray(lanePath) || lanePath.length < 2) {
    issues.push(`${path}.path must be an array of at least two points`);
    return null;
  }
  const points = lanePath.map((point, index) =>
    validatePoint(point, `${path}.path[${index}]`, issues),
  );
  if (
    !isFiniteNumber(minSpawnIntervalTicks) ||
    !isFiniteNumber(maxSpawnIntervalTicks) ||
    minSpawnIntervalTicks < 1 ||
    maxSpawnIntervalTicks < minSpawnIntervalTicks
  ) {
    issues.push(
      `${path} must have 1 <= minSpawnIntervalTicks <= maxSpawnIntervalTicks (finite numbers)`,
    );
    return null;
  }
  if (points.some((point) => point === null)) return null;
  return {
    id,
    path: points as LevelPoint[],
    minSpawnIntervalTicks,
    maxSpawnIntervalTicks,
  };
}

function validateCrossing(value: unknown, path: string, issues: string[]): LevelCrossing | null {
  if (!isRecord(value)) {
    issues.push(`${path} must be an object`);
    return null;
  }
  const { id, zone, button, walkDurationTicks, warningDurationTicks, cooldownTicks } = value;
  if (typeof id !== "string" || id.length === 0) {
    issues.push(`${path}.id must be a non-empty string`);
    return null;
  }
  const validatedZone = validateRect(zone, `${path}.zone`, issues);
  const validatedButton = validatePoint(button, `${path}.button`, issues);
  if (
    !isFiniteNumber(walkDurationTicks) ||
    !isFiniteNumber(warningDurationTicks) ||
    !isFiniteNumber(cooldownTicks) ||
    walkDurationTicks < 1 ||
    warningDurationTicks < 1 ||
    cooldownTicks < 0
  ) {
    issues.push(
      `${path} must have walkDurationTicks >= 1, warningDurationTicks >= 1 and cooldownTicks >= 0`,
    );
    return null;
  }
  if (validatedZone === null || validatedButton === null) return null;
  return {
    id,
    zone: validatedZone,
    button: validatedButton,
    walkDurationTicks,
    warningDurationTicks,
    cooldownTicks,
  };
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

  // Traffic fields are optional; a level without a road defaults to no traffic.
  const trafficLanesRaw = data.trafficLanes === undefined ? [] : data.trafficLanes;
  if (!Array.isArray(trafficLanesRaw)) {
    issues.push("trafficLanes must be an array when present");
  }
  const trafficLanes = Array.isArray(trafficLanesRaw)
    ? trafficLanesRaw.map((lane, index) =>
        validateTrafficLane(lane, `trafficLanes[${index}]`, issues),
      )
    : [];

  const safeMarkersRaw = data.safePavementMarkers === undefined ? [] : data.safePavementMarkers;
  if (!Array.isArray(safeMarkersRaw)) {
    issues.push("safePavementMarkers must be an array when present");
  }
  const safePavementMarkers = Array.isArray(safeMarkersRaw)
    ? safeMarkersRaw.map((point, index) =>
        validatePoint(point, `safePavementMarkers[${index}]`, issues),
      )
    : [];

  const protectedZonesRaw = data.protectedZones === undefined ? [] : data.protectedZones;
  if (!Array.isArray(protectedZonesRaw)) {
    issues.push("protectedZones must be an array when present");
  }
  const protectedZones = Array.isArray(protectedZonesRaw)
    ? protectedZonesRaw.map((rect, index) => validateRect(rect, `protectedZones[${index}]`, issues))
    : [];

  const randomSeed = isFiniteNumber(data.randomSeed) ? data.randomSeed : 0;

  // Optional starting package type; the simulation validates the id against its registry.
  let startingPackageDefinitionId: string | undefined;
  if (data.startingPackageDefinitionId !== undefined) {
    if (
      typeof data.startingPackageDefinitionId === "string" &&
      data.startingPackageDefinitionId.length > 0
    ) {
      startingPackageDefinitionId = data.startingPackageDefinitionId;
    } else {
      issues.push("startingPackageDefinitionId must be a non-empty string when present");
    }
  }

  // Optional single crossing.
  const crossing =
    data.crossing === undefined ? undefined : validateCrossing(data.crossing, "crossing", issues);

  if (
    issues.length > 0 ||
    id === null ||
    bluePoint === null ||
    redPoint === null ||
    depotPosition === null ||
    staticRects.some((rect) => rect === null) ||
    deliveryZones.some((zone) => zone === null) ||
    trafficLanes.some((lane) => lane === null) ||
    safePavementMarkers.some((point) => point === null) ||
    protectedZones.some((rect) => rect === null) ||
    crossing === null
  ) {
    throw new LevelValidationError(`Level definition is invalid: ${issues.join("; ")}`, issues);
  }

  return {
    id,
    staticRects: staticRects as LevelRect[],
    spawnPoints: { blue: bluePoint, red: redPoint },
    deliveryZones: deliveryZones as LevelDeliveryZone[],
    depotPosition,
    trafficLanes: trafficLanes as LevelTrafficLane[],
    safePavementMarkers: safePavementMarkers as LevelPoint[],
    protectedZones: protectedZones as LevelRect[],
    randomSeed,
    ...(crossing === undefined ? {} : { crossing }),
    ...(startingPackageDefinitionId === undefined ? {} : { startingPackageDefinitionId }),
  };
}
