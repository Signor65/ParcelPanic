import type { Rect } from "./collision/aabb.js";
import { rectsIntersect } from "./collision/aabb.js";
import type { LaneStopLine, TrafficLane, VehicleBody } from "./TrafficSimulation.js";
import { vehicleRect } from "./TrafficSimulation.js";

export type CrossingPhase = "idle" | "clearing" | "walk" | "warning";

export interface CrossingDefinition {
  readonly id: string;
  readonly zone: Rect;
  readonly button: { readonly x: number; readonly y: number };
  readonly walkDurationTicks: number;
  readonly warningDurationTicks: number;
  readonly cooldownTicks: number;
}

export interface CrossingState {
  readonly phase: CrossingPhase;
  // Tick at which the current timed phase (walk/warning) ends. Unused for idle/clearing.
  readonly phaseEndsAtTick: number;
  // Tick from which the button may be pressed again (cooldown gate).
  readonly readyAtTick: number;
}

export function createCrossingState(): CrossingState {
  return { phase: "idle", phaseEndsAtTick: 0, readyAtTick: 0 };
}

// The traffic light is red (vehicles must stop at the line) whenever a cycle is running.
export function isCrossingRed(state: CrossingState): boolean {
  return state.phase !== "idle";
}

// Attempts to start a crossing cycle. Returns the new state, or null when the press is
// rejected because a cycle is already running or the cooldown has not elapsed.
export function pressCrossingButton(state: CrossingState, tick: number): CrossingState | null {
  if (state.phase !== "idle") return null;
  if (tick < state.readyAtTick) return null;
  return { phase: "clearing", phaseEndsAtTick: 0, readyAtTick: state.readyAtTick };
}

// Advances the crossing state machine one tick.
//   clearing -> walk    once the zone is clear of vehicles
//   walk     -> warning after walkDurationTicks
//   warning  -> idle    after warningDurationTicks (and arms the cooldown)
export function stepCrossing(
  state: CrossingState,
  definition: CrossingDefinition,
  crossingClear: boolean,
  tick: number,
): CrossingState {
  switch (state.phase) {
    case "idle":
      return state;
    case "clearing":
      if (!crossingClear) return state;
      return {
        phase: "walk",
        phaseEndsAtTick: tick + definition.walkDurationTicks,
        readyAtTick: state.readyAtTick,
      };
    case "walk":
      if (tick < state.phaseEndsAtTick) return state;
      return {
        phase: "warning",
        phaseEndsAtTick: tick + definition.warningDurationTicks,
        readyAtTick: state.readyAtTick,
      };
    case "warning":
      if (tick < state.phaseEndsAtTick) return state;
      return {
        phase: "idle",
        phaseEndsAtTick: 0,
        readyAtTick: tick + definition.cooldownTicks,
      };
    default: {
      const exhaustive: never = state.phase;
      return exhaustive;
    }
  }
}

export function crossingZoneClear(zone: Rect, vehicles: readonly VehicleBody[]): boolean {
  for (const vehicle of vehicles) {
    if (rectsIntersect(zone, vehicleRect(vehicle))) return false;
  }
  return true;
}

// The stop line at which a lane's vehicles must halt when the light is red: their leading
// edge reaches the near edge of the crossing zone. Returns null for a non-horizontal lane or
// when the crossing near edge does not lie within the lane's x-range (that lane is not
// stopped). Widthless here; the leading-edge offset is applied per vehicle in stepTraffic.
export function laneStopLine(lane: TrafficLane, zone: Rect): LaneStopLine | null {
  const start = lane.path[0];
  const end = lane.path[lane.path.length - 1];
  if (start === undefined || end === undefined) return null;
  const dx = end.x - start.x;
  if (dx === 0) return null;
  const directionX: 1 | -1 = dx > 0 ? 1 : -1;
  const nearEdgeX = dx > 0 ? zone.x : zone.x + zone.width;
  const minX = Math.min(start.x, end.x);
  const maxX = Math.max(start.x, end.x);
  if (nearEdgeX <= minX || nearEdgeX >= maxX) return null;
  return { nearEdgeX, directionX, startX: start.x, endX: end.x };
}
