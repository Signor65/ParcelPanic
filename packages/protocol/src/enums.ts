export type InputAction = "left" | "right" | "jump" | "action";

export type TeamId = "blue" | "red";

export type MatchPhase = "lobby" | "inProgress" | "results" | "complete";

export type CourierAnimation = "idle" | "run" | "skid" | "jump" | "fall" | "land";

export type PackageLifecycleState =
  "atDepot" | "carried" | "grounded" | "thrown" | "delivered" | "destroyed";

export interface TeamRecord<T> {
  readonly blue: T;
  readonly red: T;
}
