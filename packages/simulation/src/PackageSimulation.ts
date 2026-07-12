import type { PackageLifecycleState, TeamId } from "@parcel-panic/protocol";
import type { Rect } from "./collision/aabb.js";
import { resolveHorizontalAxis, resolveVerticalAxis } from "./collision/aabb.js";
import { getPackageDefinition, packageSizePx } from "./PackageDefinitions.js";
import {
  DAMAGE_PER_IMPACT_SPEED,
  DAMAGE_SPEED_THRESHOLD_PX_PER_S,
  GRAVITY_PX_PER_S2,
  MAX_FALL_SPEED_PX_PER_S,
  PACKAGE_BOUNCE_HORIZONTAL_DAMPING,
  PACKAGE_MAX_CONDITION,
  PACKAGE_REST_SPEED_PX_PER_S,
  PACKAGE_RESTITUTION,
  THROW_LAUNCH_VERTICAL_RATIO,
  THROW_MAX_CHARGE_MS,
  THROW_MAX_SPEED_PX_PER_S,
  THROW_MIN_CHARGE_MS,
  THROW_MIN_SPEED_PX_PER_S,
} from "./constants.js";

// Coordinate convention: `x` is the package centre, `y` is its bottom edge.
export interface PackageBody {
  readonly id: string;
  readonly definitionId: string;
  readonly x: number;
  readonly y: number;
  readonly velocityX: number;
  readonly velocityY: number;
  readonly width: number;
  readonly height: number;
  readonly lifecycleState: PackageLifecycleState;
  readonly carriedByTeamId: TeamId | null;
  readonly condition: number; // 0..100
  readonly respawnAtTick: number; // when destroyed, the tick at which it respawns
  // While grounded in a protected zone, only this team may pick it up until the tick below.
  readonly protectedForTeamId: TeamId | null;
  readonly protectedUntilTick: number;
}

export function createPackageBody(
  id: string,
  definitionId: string,
  x: number,
  y: number,
): PackageBody {
  const size = packageSizePx(getPackageDefinition(definitionId).size);
  return {
    id,
    definitionId,
    x,
    y,
    velocityX: 0,
    velocityY: 0,
    width: size,
    height: size,
    lifecycleState: "atDepot",
    carriedByTeamId: null,
    condition: PACKAGE_MAX_CONDITION,
    respawnAtTick: 0,
    protectedForTeamId: null,
    protectedUntilTick: 0,
  };
}

// Grants pickup protection to the placing team for a fixed duration. Applied when a package is
// gently placed inside a protected zone; the opposing team cannot steal it until it expires.
export function protectPackage(pkg: PackageBody, teamId: TeamId, untilTick: number): PackageBody {
  return { ...pkg, protectedForTeamId: teamId, protectedUntilTick: untilTick };
}

// True when the package is protected against pickup by a team other than its protector.
export function isProtectedFromTeam(pkg: PackageBody, teamId: TeamId, tick: number): boolean {
  return (
    tick < pkg.protectedUntilTick &&
    pkg.protectedForTeamId !== null &&
    pkg.protectedForTeamId !== teamId
  );
}

// Condition damage from an impact. A gentle placement (impactSpeed at or below the threshold)
// does no damage; faster impacts and more fragile packages take more.
export function computeImpactDamage(impactSpeedPxPerS: number, fragility: number): number {
  const overThreshold = Math.max(0, impactSpeedPxPerS - DAMAGE_SPEED_THRESHOLD_PX_PER_S);
  return overThreshold * DAMAGE_PER_IMPACT_SPEED * fragility;
}

export function damagePackage(pkg: PackageBody, amount: number): PackageBody {
  if (amount <= 0) return pkg;
  return { ...pkg, condition: Math.max(0, pkg.condition - amount) };
}

// Delivery condition grade (GAME_DESIGN.md §6.3): fraction of the condition bonus earned.
export function conditionGradeFraction(condition: number): number {
  if (condition >= 90) return 1;
  if (condition >= 70) return 0.75;
  if (condition >= 40) return 0.4;
  if (condition >= 1) return 0.1;
  return 0;
}

export function attachPackageToCarrier(
  pkg: PackageBody,
  teamId: TeamId,
  anchorX: number,
  anchorY: number,
): PackageBody {
  return {
    ...pkg,
    x: anchorX,
    y: anchorY,
    velocityX: 0,
    velocityY: 0,
    lifecycleState: "carried",
    carriedByTeamId: teamId,
    protectedForTeamId: null,
    protectedUntilTick: 0,
  };
}

export function placePackageOnGround(pkg: PackageBody, x: number, y: number): PackageBody {
  return {
    ...pkg,
    x,
    y,
    velocityX: 0,
    velocityY: 0,
    lifecycleState: "grounded",
    carriedByTeamId: null,
    protectedForTeamId: null,
    protectedUntilTick: 0,
  };
}

export function deliverPackage(pkg: PackageBody): PackageBody {
  return {
    ...pkg,
    velocityX: 0,
    velocityY: 0,
    lifecycleState: "delivered",
    carriedByTeamId: null,
    protectedForTeamId: null,
    protectedUntilTick: 0,
  };
}

export function throwPackage(
  pkg: PackageBody,
  x: number,
  y: number,
  velocityX: number,
  velocityY: number,
): PackageBody {
  return {
    ...pkg,
    x,
    y,
    velocityX,
    velocityY,
    lifecycleState: "thrown",
    carriedByTeamId: null,
    protectedForTeamId: null,
    protectedUntilTick: 0,
  };
}

// True when a carry-action release of this charge should throw rather than place.
export function isThrowCharge(heldMs: number): boolean {
  return heldMs >= THROW_MIN_CHARGE_MS;
}

// Deterministic throw velocity from facing direction and (capped) charge duration.
export function computeThrowVelocity(
  facing: -1 | 1,
  heldMs: number,
): { readonly velocityX: number; readonly velocityY: number } {
  const clampedMs = Math.min(Math.max(heldMs, THROW_MIN_CHARGE_MS), THROW_MAX_CHARGE_MS);
  const chargeFraction =
    (clampedMs - THROW_MIN_CHARGE_MS) / (THROW_MAX_CHARGE_MS - THROW_MIN_CHARGE_MS);
  const speed =
    THROW_MIN_SPEED_PX_PER_S +
    chargeFraction * (THROW_MAX_SPEED_PX_PER_S - THROW_MIN_SPEED_PX_PER_S);
  return { velocityX: facing * speed, velocityY: -speed * THROW_LAUNCH_VERTICAL_RATIO };
}

function packageRect(pkg: PackageBody): Rect {
  return { x: pkg.x - pkg.width / 2, y: pkg.y - pkg.height, width: pkg.width, height: pkg.height };
}

// Integrates one fixed step of a thrown package: gravity, per-axis AABB collision,
// limited bounce, and settling to `grounded`. Collision geometry is axis-aligned;
// any visual rotation is derived from velocity by the renderer and never fed back here.
export function stepThrownPackage(
  pkg: PackageBody,
  dtSeconds: number,
  staticRects: readonly Rect[],
): PackageBody {
  let velocityX = pkg.velocityX;
  let velocityY = Math.min(MAX_FALL_SPEED_PX_PER_S, pkg.velocityY + GRAVITY_PX_PER_S2 * dtSeconds);

  const horizontal = resolveHorizontalAxis(packageRect(pkg), velocityX * dtSeconds, staticRects);
  const centerX = horizontal.position + pkg.width / 2;
  if (horizontal.collided) {
    velocityX = -velocityX * PACKAGE_RESTITUTION;
  }

  const afterHorizontal: Rect = { ...packageRect(pkg), x: centerX - pkg.width / 2 };
  const vertical = resolveVerticalAxis(afterHorizontal, velocityY * dtSeconds, staticRects);
  const bottomY = vertical.position + pkg.height;

  let lifecycleState: PackageLifecycleState = "thrown";
  let condition = pkg.condition;
  if (vertical.collided) {
    // Ground impact damages the package based on its landing speed and fragility.
    const fragility = getPackageDefinition(pkg.definitionId).fragility;
    condition = Math.max(0, condition - computeImpactDamage(Math.abs(velocityY), fragility));
    if (vertical.grounded) {
      if (Math.abs(velocityY) > PACKAGE_REST_SPEED_PX_PER_S) {
        velocityY = -velocityY * PACKAGE_RESTITUTION;
        velocityX = velocityX * PACKAGE_BOUNCE_HORIZONTAL_DAMPING;
      } else {
        velocityX = 0;
        velocityY = 0;
        lifecycleState = "grounded";
      }
    } else {
      velocityY = -velocityY * PACKAGE_RESTITUTION;
    }
  }

  return {
    ...pkg,
    x: centerX,
    y: bottomY,
    velocityX,
    velocityY,
    lifecycleState,
    condition,
  };
}
