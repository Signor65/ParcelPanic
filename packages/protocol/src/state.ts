import type { CourierAnimation, MatchPhase, PackageLifecycleState, TeamId } from "./enums.js";

export interface TeamInputState {
  readonly left: boolean;
  readonly right: boolean;
  readonly jumpPressedThisTick: boolean;
  readonly actionPressedThisTick: boolean;
  readonly actionReleasedThisTick: boolean;
  readonly actionHeldDurationMs: number;
}

export interface MatchState {
  readonly phase: MatchPhase;
  readonly shiftNumber: number;
  readonly remainingTimeMs: number;
  readonly randomSeed: number;
  readonly blueDeliveries: number;
  readonly redDeliveries: number;
}

export interface NetworkCourierState {
  readonly teamId: TeamId;
  readonly x: number;
  readonly y: number;
  readonly velocityX: number;
  readonly velocityY: number;
  readonly facing: -1 | 1;
  readonly animation: CourierAnimation;
  readonly carriedPackageId?: string;
}

export interface NetworkPackageState {
  readonly id: string;
  readonly definitionId: string;
  readonly lifecycleState: PackageLifecycleState;
  readonly x: number;
  readonly y: number;
  readonly velocityX: number;
  readonly velocityY: number;
  readonly carriedByTeamId?: TeamId;
}
