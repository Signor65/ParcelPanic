import type { PackageLifecycleState, TeamId } from "@parcel-panic/protocol";
import { PACKAGE_SIZE_PX } from "./constants.js";

export interface PackageBody {
  readonly id: string;
  readonly x: number;
  readonly y: number;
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
    lifecycleState: "carried",
    carriedByTeamId: teamId,
  };
}

export function placePackageOnGround(pkg: PackageBody, x: number, y: number): PackageBody {
  return {
    ...pkg,
    x,
    y,
    lifecycleState: "grounded",
    carriedByTeamId: null,
  };
}

export function deliverPackage(pkg: PackageBody): PackageBody {
  return {
    ...pkg,
    lifecycleState: "delivered",
    carriedByTeamId: null,
  };
}
