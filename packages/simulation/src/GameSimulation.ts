import type { TeamId, TeamInputState, TeamRecord } from "@parcel-panic/protocol";
import type { Rect } from "./collision/aabb.js";
import { rectsIntersect } from "./collision/aabb.js";
import type { CourierBody } from "./CourierSimulation.js";
import { createCourierBody, stepCourierPhysics } from "./CourierSimulation.js";
import type { PackageBody } from "./PackageSimulation.js";
import {
  attachPackageToCarrier,
  computeImpactDamage,
  computeThrowVelocity,
  conditionGradeFraction,
  createPackageBody,
  damagePackage,
  isProtectedFromTeam,
  isThrowCharge,
  placePackageOnGround,
  protectPackage,
  stepThrownPackage,
  throwPackage,
} from "./PackageSimulation.js";
import { DEFAULT_PACKAGE_DEFINITION_ID, getPackageDefinition } from "./PackageDefinitions.js";
import {
  BUTTON_PRESS_RANGE_PX,
  CARRY_ANCHOR_OFFSET_Y_PX,
  COLLISION_IMPULSE_PX_PER_S,
  COLLISION_UPWARD_IMPULSE_PX_PER_S,
  PACKAGE_PROTECTION_TICKS,
  PACKAGE_RESPAWN_DELAY_TICKS,
  PICKUP_RANGE_PX,
  SHOVE_BASE_IMPULSE_PX_PER_S,
  SHOVE_COOLDOWN_TICKS,
  SHOVE_DROP_SPEED_THRESHOLD_PX_PER_S,
  SHOVE_IMMUNITY_TICKS,
  SHOVE_RANGE_PX,
  SHOVE_SPEED_FACTOR,
  SHOVE_UPWARD_IMPULSE_PX_PER_S,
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
  // Placing a package inside one of these grants the placing team temporary theft protection.
  readonly protectedZones?: readonly Rect[];
}

export interface DeliveryRecord {
  readonly teamId: TeamId;
  readonly packageId: string;
  readonly definitionId: string;
  readonly condition: number;
  readonly conditionBonus: number;
}

export interface GameWorldState {
  readonly tick: number;
  readonly couriers: TeamRecord<CourierBody>;
  readonly packages: readonly PackageBody[];
  readonly deliveries: TeamRecord<number>;
  readonly deliveryLog: readonly DeliveryRecord[];
  readonly traffic: TrafficState;
  readonly crossing: CrossingState;
}

export function createInitialWorldState(
  config: GameWorldConfig,
  spawnPoints: TeamRecord<{ readonly x: number; readonly y: number }>,
  packageId = "package-1",
  packageDefinitionId: string = DEFAULT_PACKAGE_DEFINITION_ID,
): GameWorldState {
  return {
    tick: 0,
    couriers: {
      blue: createCourierBody(spawnPoints.blue.x, spawnPoints.blue.y),
      red: createCourierBody(spawnPoints.red.x, spawnPoints.red.y),
    },
    packages: [
      createPackageBody(
        packageId,
        packageDefinitionId,
        config.depotPosition.x,
        config.depotPosition.y,
      ),
    ],
    deliveries: { blue: 0, red: 0 },
    deliveryLog: [],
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
  teamId: TeamId,
  tick: number,
): PackageBody | null {
  let best: PackageBody | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const pkg of packages) {
    if (pkg.lifecycleState !== "atDepot" && pkg.lifecycleState !== "grounded") continue;
    // A package protected for the other team cannot be stolen until protection expires.
    if (isProtectedFromTeam(pkg, teamId, tick)) continue;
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
  protectedZones: readonly Rect[],
  tick: number,
): {
  courier: CourierBody;
  packages: readonly PackageBody[];
  deliveries: TeamRecord<number>;
  deliveryRecord?: DeliveryRecord;
} {
  const unchanged = { courier, packages, deliveries };

  // Empty-handed: a press attempts a pickup. Releases do nothing.
  if (courier.carriedPackageId === null) {
    if (!input.actionPressedThisTick) return unchanged;
    const target = findPickupTarget(packages, courier, teamId, tick);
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
    const carried = packages.find((pkg) => pkg.id === carriedId);
    const definitionId = carried?.definitionId ?? DEFAULT_PACKAGE_DEFINITION_ID;
    const condition = carried?.condition ?? 0;
    const conditionBonus =
      getPackageDefinition(definitionId).conditionBonus * conditionGradeFraction(condition);
    const updatedPackages = packages.map((pkg) =>
      pkg.id === carriedId
        ? createPackageBody(pkg.id, definitionId, depotPosition.x, depotPosition.y)
        : pkg,
    );
    const updatedDeliveries = updateTeam(deliveries, teamId, getTeam(deliveries, teamId) + 1);
    return {
      courier: { ...courier, carriedPackageId: null },
      packages: updatedPackages,
      deliveries: updatedDeliveries,
      deliveryRecord: { teamId, packageId: carriedId, definitionId, condition, conditionBonus },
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
  const inProtectedZone = protectedZones.some((zone) => rectsIntersect(courierRect(courier), zone));
  const updatedPackages = packages.map((pkg) => {
    if (pkg.id !== carriedId) return pkg;
    const grounded = placePackageOnGround(pkg, groundX, groundY);
    return inProtectedZone
      ? protectPackage(grounded, teamId, tick + PACKAGE_PROTECTION_TICKS)
      : grounded;
  });
  return { courier: { ...courier, carriedPackageId: null }, packages: updatedPackages, deliveries };
}

function updateTeam<T>(record: TeamRecord<T>, teamId: TeamId, value: T): TeamRecord<T> {
  return teamId === "blue" ? { ...record, blue: value } : { ...record, red: value };
}

function getTeam<T>(record: TeamRecord<T>, teamId: TeamId): T {
  return teamId === "blue" ? record.blue : record.red;
}

// Movement speed multiplier from the package the courier is carrying (e.g. a heavy or
// fragile package slows the courier). 1 when empty-handed.
function carriedMoveMultiplier(courier: CourierBody, packages: readonly PackageBody[]): number {
  if (courier.carriedPackageId === null) return 1;
  const carried = packages.find((pkg) => pkg.id === courier.carriedPackageId);
  if (carried === undefined) return 1;
  return getPackageDefinition(carried.definitionId).movementSpeedMultiplier;
}

// Converts any package at zero condition into a destroyed package that will respawn after a
// delay, and respawns destroyed packages whose timer has elapsed. Runs after all other
// package updates so a hit that reaches zero condition this tick is handled immediately.
function stepPackageDestruction(
  packages: readonly PackageBody[],
  depotPosition: { readonly x: number; readonly y: number },
  tick: number,
): readonly PackageBody[] {
  return packages.map((pkg) => {
    if (pkg.lifecycleState === "destroyed") {
      if (tick < pkg.respawnAtTick) return pkg;
      return createPackageBody(pkg.id, pkg.definitionId, depotPosition.x, depotPosition.y);
    }
    if (pkg.condition <= 0) {
      return {
        ...pkg,
        lifecycleState: "destroyed",
        velocityX: 0,
        velocityY: 0,
        carriedByTeamId: null,
        respawnAtTick: tick + PACKAGE_RESPAWN_DELAY_TICKS,
      };
    }
    return pkg;
  });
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
  let deliveryLog = world.deliveryLog;
  const protectedZones = config.protectedZones ?? [];

  // A stunned courier ignores all of its team's input until the stun expires.
  const effectiveInput = (teamId: TeamId): TeamInputState =>
    isStunned(getTeam(couriers, teamId), world.tick) ? STUNNED_INPUT : getTeam(inputs, teamId);

  for (const teamId of teamIds) {
    const courier = getTeam(couriers, teamId);
    const stepped = stepCourierPhysics(
      courier,
      effectiveInput(teamId),
      dtSeconds,
      config.staticRects,
      carriedMoveMultiplier(courier, packages),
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
      protectedZones,
      world.tick,
    );
    couriers = updateTeam(couriers, teamId, result.courier);
    packages = result.packages;
    deliveries = result.deliveries;
    if (result.deliveryRecord !== undefined) {
      deliveryLog = [...deliveryLog, result.deliveryRecord];
    }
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

  // Shove. Lowest empty-handed action priority (after pickup and the crossing button): an
  // empty-handed press with no package in range and no button in range shoves the opposing
  // courier if within range. Computed from a pre-shove snapshot so a mutual same-tick shove is
  // order-independent; blue is still processed before red for any tie-breaking.
  const couriersBeforeShove = couriers;
  for (const teamId of teamIds) {
    const input = effectiveInput(teamId);
    if (!input.actionPressedThisTick) continue;
    const shover = getTeam(couriersBeforeShove, teamId);
    if (shover.carriedPackageId !== null) continue;
    if (crossingDef !== undefined && isCourierInButtonRange(shover, crossingDef)) continue;
    const opponentTeam: TeamId = teamId === "blue" ? "red" : "blue";
    const target = getTeam(couriersBeforeShove, opponentTeam);
    const shove = resolveShove(shover, target, world.tick);
    if (shove === null) continue;
    couriers = updateTeam(couriers, teamId, {
      ...getTeam(couriers, teamId),
      shoveCooldownUntilTick: shove.shoverCooldownUntilTick,
    });
    couriers = updateTeam(couriers, opponentTeam, {
      ...getTeam(couriers, opponentTeam),
      velocityX: shove.targetVelocityX,
      velocityY: shove.targetVelocityY,
      grounded: false,
      shoveImmuneUntilTick: shove.targetImmuneUntilTick,
      carriedPackageId: shove.dropsPackage
        ? null
        : getTeam(couriers, opponentTeam).carriedPackageId,
    });
    if (shove.dropsPackage && target.carriedPackageId !== null) {
      const droppedId = target.carriedPackageId;
      packages = packages.map((pkg) =>
        pkg.id === droppedId
          ? placePackageOnGround(pkg, courierCenterX(target), target.y + target.height)
          : pkg,
      );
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
      // A vehicle impact drops the parcel and damages it substantially (scaled by fragility).
      const impactSpeed = Math.abs(hit.velocityX);
      packages = packages.map((pkg) => {
        if (pkg.id !== droppedId) return pkg;
        const fragility = getPackageDefinition(pkg.definitionId).fragility;
        const grounded = placePackageOnGround(
          pkg,
          courierCenterX(courier),
          courier.y + courier.height,
        );
        return damagePackage(grounded, computeImpactDamage(impactSpeed, fragility));
      });
    }
  }

  // Destroy any package at zero condition and respawn destroyed packages after the delay.
  packages = stepPackageDestruction(packages, config.depotPosition, world.tick);

  return {
    tick: world.tick + 1,
    couriers,
    packages,
    deliveries,
    deliveryLog,
    traffic,
    crossing,
  };
}

interface ShoveResult {
  readonly shoverCooldownUntilTick: number;
  readonly targetVelocityX: number;
  readonly targetVelocityY: number;
  readonly targetImmuneUntilTick: number;
  readonly dropsPackage: boolean;
}

// Resolves an empty-handed shove of `target` by `shover`. Returns null when out of range, the
// shover is on cooldown, or the target is still immune (anti-stun-lock). Strength scales with
// the shover's movement speed; a fast enough shove knocks a carried parcel loose. No stun.
function resolveShove(shover: CourierBody, target: CourierBody, tick: number): ShoveResult | null {
  const dx = courierCenterX(target) - courierCenterX(shover);
  const dy = target.y + target.height / 2 - (shover.y + shover.height / 2);
  if (Math.hypot(dx, dy) > SHOVE_RANGE_PX) return null;
  if (tick < shover.shoveCooldownUntilTick) return null;
  if (tick < target.shoveImmuneUntilTick) return null;

  const speed = Math.abs(shover.velocityX);
  const direction = Math.sign(dx) || shover.facing;
  const impulse = SHOVE_BASE_IMPULSE_PX_PER_S + SHOVE_SPEED_FACTOR * speed;
  return {
    shoverCooldownUntilTick: tick + SHOVE_COOLDOWN_TICKS,
    targetVelocityX: direction * impulse,
    targetVelocityY: -SHOVE_UPWARD_IMPULSE_PX_PER_S,
    targetImmuneUntilTick: tick + SHOVE_IMMUNITY_TICKS,
    dropsPackage: speed >= SHOVE_DROP_SPEED_THRESHOLD_PX_PER_S,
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
