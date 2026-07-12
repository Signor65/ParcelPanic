import type { Rect } from "./collision/aabb.js";
import { rectsIntersect } from "./collision/aabb.js";
import { nextFloat, nextInt, type RngState } from "./Rng.js";

export type VehicleType = "car" | "van" | "truck";

export interface VehicleDefinition {
  readonly type: VehicleType;
  readonly width: number;
  readonly height: number;
  readonly speedPxPerS: number;
  // Fast vehicles trigger the client warning cue before they reach the crossing.
  readonly isFast: boolean;
  // Severe hits return the courier to the nearest safe pavement marker.
  readonly severeOnHit: boolean;
}

export const VEHICLE_DEFINITIONS: Readonly<Record<VehicleType, VehicleDefinition>> = {
  car: { type: "car", width: 72, height: 34, speedPxPerS: 300, isFast: true, severeOnHit: true },
  van: { type: "van", width: 96, height: 44, speedPxPerS: 210, isFast: false, severeOnHit: false },
  truck: {
    type: "truck",
    width: 128,
    height: 52,
    speedPxPerS: 140,
    isFast: false,
    severeOnHit: false,
  },
};

export interface LanePoint {
  readonly x: number;
  readonly y: number;
}

// A server-defined lane. `path` is the vehicles' ground line (bottom-centre);
// spawn intervals are drawn from the match RNG between the two bounds (in ticks).
export interface TrafficLane {
  readonly id: string;
  readonly path: readonly LanePoint[];
  readonly minSpawnIntervalTicks: number;
  readonly maxSpawnIntervalTicks: number;
}

export interface VehicleBody {
  readonly id: string;
  readonly laneId: string;
  readonly type: VehicleType;
  readonly pathProgress: number; // 0..1 along the lane path
  readonly x: number; // top-left
  readonly y: number; // top-left
  readonly width: number;
  readonly height: number;
  readonly velocityX: number; // signed travel speed, for facing and warning cues
}

interface LaneRuntime {
  readonly laneId: string;
  readonly ticksUntilNextSpawn: number;
}

export interface TrafficState {
  readonly vehicles: readonly VehicleBody[];
  readonly lanes: readonly LaneRuntime[];
  readonly nextVehicleSerial: number;
  readonly rng: RngState;
}

function pathLength(path: readonly LanePoint[]): number {
  let length = 0;
  for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1]!;
    const b = path[i]!;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return length;
}

function pointAtProgress(path: readonly LanePoint[], progress: number): LanePoint {
  const clamped = Math.min(Math.max(progress, 0), 1);
  const total = pathLength(path);
  if (total === 0) return path[0] ?? { x: 0, y: 0 };
  let remaining = clamped * total;
  for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1]!;
    const b = path[i]!;
    const segment = Math.hypot(b.x - a.x, b.y - a.y);
    if (remaining <= segment || i === path.length - 1) {
      const t = segment === 0 ? 0 : remaining / segment;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    remaining -= segment;
  }
  return path[path.length - 1]!;
}

function laneDirectionX(path: readonly LanePoint[]): number {
  const start = path[0]!;
  const end = path[path.length - 1]!;
  return Math.sign(end.x - start.x) || 1;
}

function placeVehicle(
  lane: TrafficLane,
  type: VehicleType,
  id: string,
  progress: number,
): VehicleBody {
  const def = VEHICLE_DEFINITIONS[type];
  const point = pointAtProgress(lane.path, progress);
  return {
    id,
    laneId: lane.id,
    type,
    pathProgress: progress,
    x: point.x - def.width / 2,
    y: point.y - def.height,
    width: def.width,
    height: def.height,
    velocityX: laneDirectionX(lane.path) * def.speedPxPerS,
  };
}

function chooseVehicleType(rng: RngState): {
  readonly type: VehicleType;
  readonly state: RngState;
} {
  const { value, state } = nextFloat(rng);
  const type: VehicleType = value < 0.5 ? "car" : value < 0.8 ? "van" : "truck";
  return { type, state };
}

export function createTrafficState(lanes: readonly TrafficLane[], rng: RngState): TrafficState {
  let state = rng;
  const runtimes: LaneRuntime[] = [];
  for (const lane of lanes) {
    const draw = nextInt(state, lane.minSpawnIntervalTicks, lane.maxSpawnIntervalTicks);
    state = draw.state;
    runtimes.push({ laneId: lane.id, ticksUntilNextSpawn: draw.value });
  }
  return { vehicles: [], lanes: runtimes, nextVehicleSerial: 0, rng: state };
}

export function stepTraffic(
  traffic: TrafficState,
  lanes: readonly TrafficLane[],
  dtSeconds: number,
): TrafficState {
  const laneById = new Map(lanes.map((lane) => [lane.id, lane]));

  // Advance existing vehicles; despawn any that have left the far end of their lane.
  const advanced: VehicleBody[] = [];
  for (const vehicle of traffic.vehicles) {
    const lane = laneById.get(vehicle.laneId);
    if (lane === undefined) continue;
    const def = VEHICLE_DEFINITIONS[vehicle.type];
    const total = pathLength(lane.path);
    const nextProgress =
      total === 0 ? 1 : vehicle.pathProgress + (def.speedPxPerS * dtSeconds) / total;
    if (nextProgress >= 1) continue;
    advanced.push(placeVehicle(lane, vehicle.type, vehicle.id, nextProgress));
  }

  // Tick spawn timers in a fixed lane order; new vehicles enter at path progress 0.
  let rng = traffic.rng;
  let serial = traffic.nextVehicleSerial;
  const spawned: VehicleBody[] = [];
  const runtimes: LaneRuntime[] = [];
  for (const runtime of traffic.lanes) {
    const lane = laneById.get(runtime.laneId);
    if (lane === undefined) {
      runtimes.push(runtime);
      continue;
    }
    let ticksUntilNextSpawn = runtime.ticksUntilNextSpawn - 1;
    if (ticksUntilNextSpawn <= 0) {
      const typeDraw = chooseVehicleType(rng);
      rng = typeDraw.state;
      spawned.push(placeVehicle(lane, typeDraw.type, `veh-${serial}`, 0));
      serial += 1;
      const intervalDraw = nextInt(rng, lane.minSpawnIntervalTicks, lane.maxSpawnIntervalTicks);
      rng = intervalDraw.state;
      ticksUntilNextSpawn = intervalDraw.value;
    }
    runtimes.push({ laneId: runtime.laneId, ticksUntilNextSpawn });
  }

  return {
    vehicles: [...advanced, ...spawned],
    lanes: runtimes,
    nextVehicleSerial: serial,
    rng,
  };
}

export function vehicleRect(vehicle: VehicleBody): Rect {
  return { x: vehicle.x, y: vehicle.y, width: vehicle.width, height: vehicle.height };
}

// Returns the vehicle overlapping the given rect, choosing deterministically by id
// when more than one overlaps at once. Vehicles are never modified here.
export function findVehicleCollision(
  courierRect: Rect,
  vehicles: readonly VehicleBody[],
): VehicleBody | null {
  let hit: VehicleBody | null = null;
  for (const vehicle of vehicles) {
    if (!rectsIntersect(courierRect, vehicleRect(vehicle))) continue;
    if (hit === null || vehicle.id < hit.id) {
      hit = vehicle;
    }
  }
  return hit;
}
