import type { TeamRecord } from "@parcel-panic/protocol";

export interface LevelRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface LevelPoint {
  readonly x: number;
  readonly y: number;
}

export interface LevelDeliveryZone {
  readonly teamId: "blue" | "red";
  readonly rect: LevelRect;
}

export interface LevelTrafficLane {
  readonly id: string;
  readonly path: readonly LevelPoint[];
  readonly minSpawnIntervalTicks: number;
  readonly maxSpawnIntervalTicks: number;
}

export interface LevelCrossing {
  readonly id: string;
  readonly zone: LevelRect;
  readonly button: LevelPoint;
  readonly walkDurationTicks: number;
  readonly warningDurationTicks: number;
  readonly cooldownTicks: number;
}

export interface LevelDefinition {
  readonly id: string;
  readonly staticRects: readonly LevelRect[];
  readonly spawnPoints: TeamRecord<LevelPoint>;
  readonly deliveryZones: readonly LevelDeliveryZone[];
  readonly depotPosition: LevelPoint;
  readonly trafficLanes: readonly LevelTrafficLane[];
  readonly safePavementMarkers: readonly LevelPoint[];
  readonly randomSeed: number;
  readonly crossing?: LevelCrossing;
  // Package definition id spawned at the depot. Omitted → the simulation default (standard box).
  readonly startingPackageDefinitionId?: string;
  // Zones where a placed package is briefly protected from theft by the other team.
  readonly protectedZones: readonly LevelRect[];
}
