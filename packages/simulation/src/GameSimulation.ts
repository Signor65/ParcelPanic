import type { TeamId, TeamInputState, TeamRecord } from "@parcel-panic/protocol";
import type { Rect } from "./collision/aabb.js";
import { rectsIntersect } from "./collision/aabb.js";
import type { CourierBody } from "./CourierSimulation.js";
import { createCourierBody, stepCourierPhysics } from "./CourierSimulation.js";
import type { PackageBody } from "./PackageSimulation.js";
import {
  attachPackageToCarrier,
  computeThrowVelocity,
  createPackageBody,
  isThrowCharge,
  placePackageOnGround,
  stepThrownPackage,
  throwPackage,
} from "./PackageSimulation.js";
import {
  BUTTON_PRESS_RANGE_PX,
  CARRY_ANCHOR_OFFSET_Y_PX,
  COLLISION_IMPULSE_PX_PER_S,
  COLLISION_UPWARD_IMPULSE_PX_PER_S,
  PICKUP_RANGE_PX,
  STUN_DURATION_TICKS,
} from "./constants.js";
import { createRng } from "./Rng.js";
import type {
  LaneStopLine,
  TrafficLane,
  TrafficState,
  TrafficStopControl,
  VehicleBody,
} from "./TrafficSimulation.js";
import {
  VEHICLE_DEFINITIONS,
  createTrafficState,
  findVehicleCollision,
  stepTraffic,
} from "./TrafficSimulation.js";
import type { CrossingDefinition, CrossingState } from "./CrossingSimulation.js";
import {
  createCrossingState,
  crossingZoneClear,
  isCrossingRed,
  laneStopLine,
  pressCrossingButton,
  stepCrossing,
} from "./CrossingSimulation.js";

export interface DeliveryZone {
  readonly teamId: TeamId;
  readonly rect: Rect;
}

export interface SafePavementMarker {
  readonly x: number;
  readonly y: number;
}

export interface GameWorldConfig {
  readonly staticRects: readonly Rect[];
  readonly deliveryZones: readonly DeliveryZone[];
  readonly depotPosition: { readonly x: number; readonly y: number };
  readonly trafficLanes: readonly TrafficLane[];
  readonly safePavementMarkers: readonly SafePavementMarker[];
  readonly randomSeed: number;
  readonly crossing?: CrossingDefinition;
}

export interface GameWorldState {
  readonly tick: number;
  readonly couriers: TeamRecord<CourierBody>;
  readonly packages: readonly PackageBody[];
  readonly deliveries: TeamRecord<number>;
  readonly traffic: TrafficState;
  readonly crossing: CrossingState;
}

export function createInitialWorldState(
  config: GameWorldConfig,
  spawnPoints: TeamRecord<{ readonly x: number; readonly y: number }>,
  packageId = "package-1",
): GameWorldState {
  return {
    tick: 0,
    couriers: {
      blue: createCourierBody(spawnPoints.blue.x, spawnPoints.blue.y),
      red: createCourierBody(spawnPoints.red.x, spawnPoints.red.y),
    },
    packages: [createPackageBody(packageId, config.depotPosition.x, config.depotPosition.y)],
    deliveries: { blue: 0, red: 0 },
    traffic: createTrafficState(config.trafficLanes, createRng(config.randomSeed)),
    crossing: createCrossingState(),
  };
}

function isCourierInButtonRange(courier: CourierBody, crossing: CrossingDefinition): boolean {
  const cx = courierCenterX(courier);
  const cy = courier.y + courier.height / 2;
  return Math.hypot(crossing.button.x - cx, crossing.button.y - cy) <= BUTTON_PRESS_RANGE_PX;
}

function buildTrafficStopControl(
  crossing: CrossingDefinition,
  lanes: readonly TrafficLane[],
): TrafficStopControl {
  const stopLineByLane = new Map<string, LaneStopLine>();
  for (const lane of lanes) {
    const stopLine = laneStopLine(lane, crossing.zone);
    if (stopLine !== null) stopLineByLane.set(lane.id, stopLine);
  }
  return { stopLineByLane };
}

const STUNNED_INPUT: TeamInputState = {
  left: false,
  right: false,
  jumpPressedThisTick: false,
  actionPressedThisTick: false,
  actionReleasedThisTick: false,
  actionHeldDurationMs: 0,
};

function isStunned(courier: CourierBody, tick: number): boolean {
  return tick < courier.stunnedUntilTick;
}

function nearestSafeMarker(
  markers: readonly SafePavementMarker[],
  courier: CourierBody,
): SafePavementMarker | null {
  let best: SafePavementMarker | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  const cx = courierCenterX(courier);
  const cy = courier.y + courier.height;
  for (const marker of markers) {
    const distance = Math.hypot(marker.x - cx, marker.y - cy);
    if (distance < bestDistance) {
      best = marker;
      bestDistance = distance;
    }
  }
  return best;
}

function courierCenterX(courier: CourierBody): number {
  return courier.x + courier.width / 2;
}

function distanceToCourier(pkg: PackageBody, courier: CourierBody): number {
  // Measure centre-to-centre. `pkg.y` is the package bottom and `courier.y` its top,
  // so a floor-resting package would otherwise sit ~one courier-height away and fall
  // outside pickup range, making a thrown package impossible to retrieve.
  const dx = pkg.x - courierCenterX(courier);
  const dy = pkg.y - pkg.height / 2 - (courier.y + courier.height / 2);
  return Math.sqrt(dx * dx + dy * dy);
}

function findPickupTarget(
  packages: readonly PackageBody[],
  courier: CourierBody,
): PackageBody | null {
  let best: PackageBody | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const pkg of packages) {
    if (pkg.lifecycleState !== "atDepot" && pkg.lifecycleState !== "grounded") continue;
    const distance = distanceToCourier(pkg, courier);
    if (distance > PICKUP_RANGE_PX) continue;
    if (
      distance < bestDistance ||
      (distance === bestDistance && (best === null || pkg.id < best.id))
    ) {
      best = pkg;
      bestDistance = distance;
    }
  }

  return best;
}

function carryAnchor(courier: CourierBody): { x: number; y: number } {
  return {
    x: courierCenterX(courier),
    y: courier.y + courier.height + CARRY_ANCHOR_OFFSET_Y_PX,
  };
}

function courierRect(courier: CourierBody): Rect {
  return { x: courier.x, y: courier.y, width: courier.width, height: courier.height };
}

function resolveActionForTeam(
  teamId: TeamId,
  courier: CourierBody,
  input: TeamInputState,
  packages: readonly PackageBody[],
  deliveries: TeamRecord<number>,
  deliveryZones: readonly DeliveryZone[],
  depotPosition: { readonly x: number; readonly y: number },
): {
  courier: CourierBody;
  packages: readonly PackageBody[];
  deliveries: TeamRecord<number>;
} {
  const unchanged = { courier, packages, deliveries };

  // Empty-handed: a press attempts a pickup. Releases do nothing.
  if (courier.carriedPackageId === null) {
    if (!input.actionPressedThisTick) return unchanged;
    const target = findPickupTarget(packages, courier);
    if (target === null) {
      return unchanged;
    }
    const anchor = carryAnchor(courier);
    const updatedPackages = packages.map((pkg) =>
      pkg.id === target.id ? attachPackageToCarrier(pkg, teamId, anchor.x, anchor.y) : pkg,
    );
    return {
      courier: { ...courier, carriedPackageId: target.id },
      packages: updatedPackages,
      deliveries,
    };
  }

  // Carrying: a press only begins/continues charging; the release resolves the action.
  if (!input.actionReleasedThisTick) return unchanged;

  const carriedId = courier.carriedPackageId;
  const zone = deliveryZones.find((z) => z.teamId === teamId);
  const standingInOwnZone = zone !== undefined && rectsIntersect(courierRect(courier), zone.rect);

  if (standingInOwnZone) {
    const updatedPackages = packages.map((pkg) =>
      pkg.id === carriedId ? createPackageBody(pkg.id, depotPosition.x, depotPosition.y) : pkg,
    );
    const updatedDeliveries = updateTeam(deliveries, teamId, getTeam(deliveries, teamId) + 1);
    return {
      courier: { ...courier, carriedPackageId: null },
      packages: updatedPackages,
      deliveries: updatedDeliveries,
    };
  }

  if (isThrowCharge(input.actionHeldDurationMs)) {
    const anchor = carryAnchor(courier);
    const { velocityX, velocityY } = computeThrowVelocity(
      courier.facing,
      input.actionHeldDurationMs,
    );
    const updatedPackages = packages.map((pkg) =>
      pkg.id === carriedId ? throwPackage(pkg, anchor.x, anchor.y, velocityX, velocityY) : pkg,
    );
    return {
      courier: { ...courier, carriedPackageId: null },
      packages: updatedPackages,
      deliveries,
    };
  }

  const groundX = courierCenterX(courier);
  const groundY = courier.y + courier.height;
  const updatedPackages = packages.map((pkg) =>
    pkg.id === carriedId ? placePackageOnGround(pkg, groundX, groundY) : pkg,
  );
  return { courier: { ...courier, carriedPackageId: null }, packages: updatedPackages, deliveries };
}

function updateTeam<T>(record: TeamRecord<T>, teamId: TeamId, value: T): TeamRecord<T> {
  return teamId === "blue" ? { ...record, blue: value } : { ...record, red: value };
}

function getTeam<T>(record: TeamRecord<T>, teamId: TeamId): T {
  return teamId === "blue" ? record.blue : record.red;
}

export function stepGameWorld(
  world: GameWorldState,
  inputs: TeamRecord<TeamInputState>,
  config: GameWorldConfig,
  dtSeconds: number,
): GameWorldState {
  const teamIds: readonly TeamId[] = ["blue", "red"];

  let couriers = world.couriers;
  let packages = world.packages;
  let deliveries = world.deliveries;

  // A stunned courier ignores all of its team's input until the stun expires.
  const effectiveInput = (teamId: TeamId): TeamInputState =>
    isStunned(getTeam(couriers, teamId), world.tick) ? STUNNED_INPUT : getTeam(inputs, teamId);

  for (const teamId of teamIds) {
    const stepped = stepCourierPhysics(
      getTeam(couriers, teamId),
      effectiveInput(teamId),
      dtSeconds,
      config.staticRects,
    );
    couriers = updateTeam(couriers, teamId, stepped);
  }

  for (const teamId of teamIds) {
    const input = effectiveInput(teamId);
    if (!input.actionPressedThisTick && !input.actionReleasedThisTick) continue;
    const result = resolveActionForTeam(
      teamId,
      getTeam(couriers, teamId),
      input,
      packages,
      deliveries,
      config.deliveryZones,
      config.depotPosition,
    );
    couriers = updateTeam(couriers, teamId, result.courier);
    packages = result.packages;
    deliveries = result.deliveries;
  }

  packages = packages.map((pkg) => {
    if (pkg.carriedByTeamId === null) return pkg;
    const anchor = carryAnchor(getTeam(couriers, pkg.carriedByTeamId));
    return { ...pkg, x: anchor.x, y: anchor.y };
  });

  // Integrate in-flight packages after carry anchoring; thrown packages are not carried.
  packages = packages.map((pkg) =>
    pkg.lifecycleState === "thrown" ? stepThrownPackage(pkg, dtSeconds, config.staticRects) : pkg,
  );

  // Crossing button. Pickup keeps priority: a courier that picked up this tick is now
  // carrying and is skipped, so the button only fires for an empty-handed courier that
  // had no package in range. Teams are processed in a fixed order for determinism.
  let crossing = world.crossing;
  const crossingDef = config.crossing;
  if (crossingDef !== undefined) {
    for (const teamId of teamIds) {
      const input = effectiveInput(teamId);
      if (!input.actionPressedThisTick) continue;
      const courier = getTeam(couriers, teamId);
      if (courier.carriedPackageId !== null) continue;
      if (!isCourierInButtonRange(courier, crossingDef)) continue;
      const pressed = pressCrossingButton(crossing, world.tick);
      if (pressed !== null) crossing = pressed;
    }
  }

  // Advance traffic (halting at the crossing while red), then resolve courier-vehicle
  // collisions. Vehicles are never displaced by couriers; a collision only affects the courier.
  const stopControl =
    crossingDef !== undefined && isCrossingRed(crossing)
      ? buildTrafficStopControl(crossingDef, config.trafficLanes)
      : undefined;
  const traffic = stepTraffic(world.traffic, config.trafficLanes, dtSeconds, stopControl);

  // Advance the crossing state machine using the post-advance vehicle positions.
  if (crossingDef !== undefined) {
    crossing = stepCrossing(
      crossing,
      crossingDef,
      crossingZoneClear(crossingDef.zone, traffic.vehicles),
      world.tick,
    );
  }

  for (const teamId of teamIds) {
    const courier = getTeam(couriers, teamId);
    // Ignore fresh hits while already stunned so a lingering overlap cannot re-stun.
    if (isStunned(courier, world.tick)) continue;
    const hit = findVehicleCollision(courierRect(courier), traffic.vehicles);
    if (hit === null) continue;

    const collision = resolveVehicleCollision(courier, hit, world.tick, config.safePavementMarkers);
    couriers = updateTeam(couriers, teamId, collision.courier);
    if (collision.droppedPackageId !== null) {
      const droppedId = collision.droppedPackageId;
      packages = packages.map((pkg) =>
        pkg.id === droppedId
          ? placePackageOnGround(pkg, courierCenterX(courier), courier.y + courier.height)
          : pkg,
      );
    }
  }

  return {
    tick: world.tick + 1,
    couriers,
    packages,
    deliveries,
    traffic,
    crossing,
  };
}

function resolveVehicleCollision(
  courier: CourierBody,
  vehicle: VehicleBody,
  tick: number,
  safePavementMarkers: readonly SafePavementMarker[],
): { readonly courier: CourierBody; readonly droppedPackageId: string | null } {
  const direction = Math.sign(vehicle.velocityX) || 1;
  let updated: CourierBody = {
    ...courier,
    velocityX: direction * COLLISION_IMPULSE_PX_PER_S,
    velocityY: -COLLISION_UPWARD_IMPULSE_PX_PER_S,
    grounded: false,
    stunnedUntilTick: tick + STUN_DURATION_TICKS,
    carriedPackageId: null,
  };

  // A severe collision returns the courier to the nearest safe pavement marker.
  if (VEHICLE_DEFINITIONS[vehicle.type].severeOnHit) {
    const marker = nearestSafeMarker(safePavementMarkers, courier);
    if (marker !== null) {
      updated = {
        ...updated,
        x: marker.x - courier.width / 2,
        y: marker.y - courier.height,
        velocityX: 0,
        velocityY: 0,
      };
    }
  }

  return { courier: updated, droppedPackageId: courier.carriedPackageId };
}
