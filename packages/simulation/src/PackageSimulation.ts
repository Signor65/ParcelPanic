import type { PackageLifecycleState, TeamId } from "@parcel-panic/protocol";
import type { Rect } from "./collision/aabb.js";
import { resolveHorizontalAxis, resolveVerticalAxis } from "./collision/aabb.js";
import {
  GRAVITY_PX_PER_S2,
  MAX_FALL_SPEED_PX_PER_S,
  PACKAGE_BOUNCE_HORIZONTAL_DAMPING,
  PACKAGE_REST_SPEED_PX_PER_S,
  PACKAGE_RESTITUTION,
  PACKAGE_SIZE_PX,
  THROW_LAUNCH_VERTICAL_RATIO,
  THROW_MAX_CHARGE_MS,
  THROW_MAX_SPEED_PX_PER_S,
  THROW_MIN_CHARGE_MS,
  THROW_MIN_SPEED_PX_PER_S,
} from "./constants.js";

// Coordinate convention: `x` is the package centre, `y` is its bottom edge.
export interface PackageBody {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly velocityX: number;
  readonly velocityY: number;
  readonly width: number;
  readonly height: number;
  readonly lifecycleState: PackageLifecycleState;
  readonly carriedByTeamId: TeamId | null;
}

export function createPackageBody(id: string, x: number, y: number): PackageBody {
  return {
    id,
    x,
    y,
    velocityX: 0,
    velocityY: 0,
    width: PACKAGE_SIZE_PX,
    height: PACKAGE_SIZE_PX,
    lifecycleState: "atDepot",
    carriedByTeamId: null,
  };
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
  };
}

export function deliverPackage(pkg: PackageBody): PackageBody {
  return {
    ...pkg,
    velocityX: 0,
    velocityY: 0,
    lifecycleState: "delivered",
    carriedByTeamId: null,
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
  if (vertical.collided) {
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
  };
}
