import type {
  CourierAnimation,
  InputAction,
  MatchPhase,
  PackageLifecycleState,
  TeamId,
} from "./enums.js";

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
  readonly condition: number;
  readonly carriedByTeamId?: TeamId;
}

export interface NetworkVehicleState {
  readonly id: string;
  readonly type: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly velocityX: number;
}

export interface NetworkCrossingState {
  readonly phase: string;
}

// One of the eight fixed seats: a team plus the semantic action it owns.
export interface SeatInfo {
  readonly teamId: TeamId;
  readonly action: InputAction;
  readonly occupied: boolean;
  readonly ready: boolean;
  readonly reserved: boolean; // held for a disconnected player awaiting reconnection
}

// The durable, synchronized view a client renders. Kept small; transient effects
// (sounds, particles) are sent as separate events, not synchronized here.
export interface MatchSnapshot {
  readonly match: MatchState;
  readonly couriers: readonly NetworkCourierState[];
  readonly packages: readonly NetworkPackageState[];
  readonly vehicles: readonly NetworkVehicleState[];
  readonly crossing: NetworkCrossingState;
  readonly seats: readonly SeatInfo[];
}
