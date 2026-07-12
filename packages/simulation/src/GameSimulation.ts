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
import { CARRY_ANCHOR_OFFSET_Y_PX, PICKUP_RANGE_PX } from "./constants.js";

export interface DeliveryZone {
  readonly teamId: TeamId;
  readonly rect: Rect;
}

export interface GameWorldConfig {
  readonly staticRects: readonly Rect[];
  readonly deliveryZones: readonly DeliveryZone[];
  readonly depotPosition: { readonly x: number; readonly y: number };
}

export interface GameWorldState {
  readonly tick: number;
  readonly couriers: TeamRecord<CourierBody>;
  readonly packages: readonly PackageBody[];
  readonly deliveries: TeamRecord<number>;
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
  };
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

  for (const teamId of teamIds) {
    const stepped = stepCourierPhysics(
      getTeam(couriers, teamId),
      getTeam(inputs, teamId),
      dtSeconds,
      config.staticRects,
    );
    couriers = updateTeam(couriers, teamId, stepped);
  }

  for (const teamId of teamIds) {
    const input = getTeam(inputs, teamId);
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

  return {
    tick: world.tick + 1,
    couriers,
    packages,
    deliveries,
  };
}
