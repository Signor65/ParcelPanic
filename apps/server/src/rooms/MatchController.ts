import type {
  InputAction,
  InputChangedMessage,
  MatchSnapshot,
  MatchState,
  NetworkCourierState,
  NetworkPackageState,
  NetworkVehicleState,
  SeatInfo,
  TeamId,
  TeamInputState,
  TeamRecord,
} from "@parcel-panic/protocol";
import {
  FIXED_DT_MS,
  FIXED_DT_SECONDS,
  TICKS_PER_SECOND,
  createInitialWorldState,
  createRng,
  nextInt,
  stepGameWorld,
  type GameWorldConfig,
  type GameWorldState,
} from "@parcel-panic/simulation";
import {
  MAX_INPUT_MESSAGES_PER_SECOND,
  RECONNECT_WINDOW_TICKS,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
} from "./constants.js";

export type MatchPhase = MatchState["phase"];

// The eight fixed seats, in the deterministic order new players are assigned.
const SEAT_ORDER: readonly { readonly teamId: TeamId; readonly action: InputAction }[] = [
  { teamId: "blue", action: "left" },
  { teamId: "blue", action: "right" },
  { teamId: "blue", action: "jump" },
  { teamId: "blue", action: "action" },
  { teamId: "red", action: "left" },
  { teamId: "red", action: "right" },
  { teamId: "red", action: "jump" },
  { teamId: "red", action: "action" },
];

const TEAM_IDS: readonly TeamId[] = ["blue", "red"];

interface Seat {
  readonly teamId: TeamId;
  readonly action: InputAction;
  occupantId: string | null;
  ready: boolean;
  reconnectToken: string | null;
  reservedUntilTick: number | null;
  // Held/edge input state owned by this seat's single action.
  held: boolean;
  jumpQueued: boolean;
  actionPressQueued: boolean;
  actionReleaseQueued: boolean;
  actionHeldMs: number;
  lastSequence: number;
  rateWindowStartTick: number;
  rateCount: number;
}

export interface JoinResult {
  readonly accepted: boolean;
  readonly reason?: string;
  readonly seat?: { readonly teamId: TeamId; readonly action: InputAction };
  readonly reconnectToken?: string;
  readonly isHost?: boolean;
}

export interface InputResult {
  readonly accepted: boolean;
  readonly reason?: string;
}

export interface StartResult {
  readonly started: boolean;
  readonly reason?: string;
}

export interface MatchControllerOptions {
  readonly config: GameWorldConfig;
  readonly spawnPoints: TeamRecord<{ readonly x: number; readonly y: number }>;
  readonly roomCode: string;
  readonly randomSeed: number;
  readonly startingPackageDefinitionId?: string;
}

// Generates a deterministic six-character room code from a seed (no Math.random).
export function generateRoomCode(seed: number): string {
  let rng = createRng(seed);
  let code = "";
  for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
    const draw = nextInt(rng, 0, ROOM_CODE_ALPHABET.length - 1);
    rng = draw.state;
    code += ROOM_CODE_ALPHABET[draw.value];
  }
  return code;
}

// Framework-agnostic authoritative match room. The Colyseus room is a thin adapter over this;
// all seat/team/action assignment, input validation, reconnection and the authoritative
// fixed-timestep simulation live here so they can be unit- and integration-tested directly.
export class MatchController {
  readonly roomCode: string;
  private readonly config: GameWorldConfig;
  private readonly spawnPoints: TeamRecord<{ readonly x: number; readonly y: number }>;
  private readonly randomSeed: number;
  private readonly startingPackageDefinitionId: string | undefined;
  private readonly seats: Seat[];

  private phase: MatchPhase = "lobby";
  private hostId: string | null = null;
  private world: GameWorldState | null = null;
  private simTick = 0; // monotonic server clock for reservations and rate limiting
  private nextTokenId = 0;

  constructor(options: MatchControllerOptions) {
    this.config = options.config;
    this.spawnPoints = options.spawnPoints;
    this.roomCode = options.roomCode;
    this.randomSeed = options.randomSeed;
    this.startingPackageDefinitionId = options.startingPackageDefinitionId;
    this.seats = SEAT_ORDER.map((seat) => ({
      teamId: seat.teamId,
      action: seat.action,
      occupantId: null,
      ready: false,
      reconnectToken: null,
      reservedUntilTick: null,
      held: false,
      jumpQueued: false,
      actionPressQueued: false,
      actionReleaseQueued: false,
      actionHeldMs: 0,
      lastSequence: 0,
      rateWindowStartTick: 0,
      rateCount: 0,
    }));
  }

  getPhase(): MatchPhase {
    return this.phase;
  }

  get hostSessionId(): string | null {
    return this.hostId;
  }

  private seatOf(sessionId: string): Seat | undefined {
    return this.seats.find((seat) => seat.occupantId === sessionId);
  }

  private seatByTeamAction(teamId: TeamId, action: InputAction): Seat {
    const seat = this.seats.find((s) => s.teamId === teamId && s.action === action);
    if (seat === undefined) throw new Error(`Missing seat ${teamId}/${action}`);
    return seat;
  }

  private clearSeatInput(seat: Seat): void {
    seat.held = false;
    seat.jumpQueued = false;
    seat.actionPressQueued = false;
    seat.actionReleaseQueued = false;
    seat.actionHeldMs = 0;
  }

  // Assigns a new player to the first free (unoccupied, unreserved) seat.
  join(sessionId: string): JoinResult {
    if (this.seatOf(sessionId) !== undefined) {
      return { accepted: false, reason: "already-joined" };
    }
    const seat = this.seats.find(
      (candidate) => candidate.occupantId === null && candidate.reservedUntilTick === null,
    );
    if (seat === undefined) {
      return { accepted: false, reason: "room-full" };
    }
    seat.occupantId = sessionId;
    seat.ready = false;
    seat.reconnectToken = `rt-${this.nextTokenId++}`;
    seat.reservedUntilTick = null;
    this.clearSeatInput(seat);
    seat.lastSequence = 0;
    const isHost = this.hostId === null;
    if (isHost) this.hostId = sessionId;
    return {
      accepted: true,
      seat: { teamId: seat.teamId, action: seat.action },
      reconnectToken: seat.reconnectToken,
      isHost,
    };
  }

  // Reclaims a reserved seat during the reconnection window using its token.
  reconnect(token: string, sessionId: string): JoinResult {
    const seat = this.seats.find(
      (candidate) =>
        candidate.occupantId === null &&
        candidate.reconnectToken === token &&
        candidate.reservedUntilTick !== null &&
        this.simTick < candidate.reservedUntilTick,
    );
    if (seat === undefined) {
      return { accepted: false, reason: "invalid-token" };
    }
    seat.occupantId = sessionId;
    seat.reservedUntilTick = null;
    if (this.hostId === null) this.hostId = sessionId;
    return {
      accepted: true,
      seat: { teamId: seat.teamId, action: seat.action },
      reconnectToken: token,
    };
  }

  setReady(sessionId: string, ready: boolean): void {
    const seat = this.seatOf(sessionId);
    if (seat === undefined || this.phase !== "lobby") return;
    seat.ready = ready;
  }

  start(sessionId: string): StartResult {
    if (this.phase !== "lobby") return { started: false, reason: "wrong-phase" };
    if (sessionId !== this.hostId) return { started: false, reason: "not-host" };
    for (const teamId of TEAM_IDS) {
      const teamSeats = this.seats.filter((seat) => seat.teamId === teamId);
      if (teamSeats.some((seat) => seat.occupantId === null)) {
        return { started: false, reason: "teams-not-full" };
      }
      if (teamSeats.some((seat) => !seat.ready)) {
        return { started: false, reason: "not-ready" };
      }
    }
    this.phase = "inProgress";
    this.world = createInitialWorldState(
      this.config,
      this.spawnPoints,
      "package-1",
      this.startingPackageDefinitionId,
    );
    return { started: true };
  }

  applyInput(sessionId: string, message: InputChangedMessage): InputResult {
    const seat = this.seatOf(sessionId);
    if (seat === undefined) return { accepted: false, reason: "unknown-player" };
    if (this.phase !== "inProgress") return { accepted: false, reason: "wrong-phase" };
    // Ownership: a player may only submit input for the one action their seat owns.
    if (message.action !== seat.action) return { accepted: false, reason: "not-owner" };
    // Sequencing: reject stale or duplicated messages (never trust client timestamps).
    if (message.sequence <= seat.lastSequence) return { accepted: false, reason: "stale-sequence" };

    if (this.simTick - seat.rateWindowStartTick >= TICKS_PER_SECOND) {
      seat.rateWindowStartTick = this.simTick;
      seat.rateCount = 0;
    }
    if (seat.rateCount >= MAX_INPUT_MESSAGES_PER_SECOND) {
      return { accepted: false, reason: "rate-limited" };
    }
    seat.rateCount += 1;
    seat.lastSequence = message.sequence;
    this.applySeatInput(seat, message.pressed);
    return { accepted: true };
  }

  private applySeatInput(seat: Seat, pressed: boolean): void {
    switch (seat.action) {
      case "left":
      case "right":
        seat.held = pressed;
        return;
      case "jump":
        if (pressed) seat.jumpQueued = true;
        return;
      case "action":
        if (pressed) {
          seat.held = true;
          seat.actionPressQueued = true;
          seat.actionHeldMs = 0;
        } else {
          seat.held = false;
          seat.actionReleaseQueued = true;
        }
        return;
      default: {
        const exhaustive: never = seat.action;
        return exhaustive;
      }
    }
  }

  // Disconnect: reserve the seat for reconnection and release its held inputs immediately.
  leave(sessionId: string): void {
    const seat = this.seatOf(sessionId);
    if (seat === undefined) return;
    seat.occupantId = null;
    seat.ready = false;
    seat.reservedUntilTick = this.simTick + RECONNECT_WINDOW_TICKS;
    this.clearSeatInput(seat);
    if (this.hostId === sessionId) {
      const nextHost = this.seats.find((candidate) => candidate.occupantId !== null);
      this.hostId = nextHost?.occupantId ?? null;
    }
  }

  private teamInput(teamId: TeamId): TeamInputState {
    const left = this.seatByTeamAction(teamId, "left");
    const right = this.seatByTeamAction(teamId, "right");
    const jump = this.seatByTeamAction(teamId, "jump");
    const action = this.seatByTeamAction(teamId, "action");
    return {
      left: left.held,
      right: right.held,
      jumpPressedThisTick: jump.jumpQueued,
      actionPressedThisTick: action.actionPressQueued,
      actionReleasedThisTick: action.actionReleaseQueued,
      actionHeldDurationMs: action.actionHeldMs,
    };
  }

  // Advances the server clock one fixed step: expires stale reservations and, while in
  // progress, folds the eight seats into two team inputs and steps the authoritative world.
  step(): void {
    this.simTick += 1;

    for (const seat of this.seats) {
      if (seat.reservedUntilTick !== null && this.simTick >= seat.reservedUntilTick) {
        seat.reservedUntilTick = null;
        seat.reconnectToken = null;
      }
    }

    if (this.phase !== "inProgress" || this.world === null) return;

    for (const seat of this.seats) {
      if (seat.action === "action" && seat.held) seat.actionHeldMs += FIXED_DT_MS;
    }

    const inputs: TeamRecord<TeamInputState> = {
      blue: this.teamInput("blue"),
      red: this.teamInput("red"),
    };
    this.world = stepGameWorld(this.world, inputs, this.config, FIXED_DT_SECONDS);

    for (const seat of this.seats) {
      seat.jumpQueued = false;
      seat.actionPressQueued = false;
      seat.actionReleaseQueued = false;
    }
  }

  private matchState(): MatchState {
    return {
      phase: this.phase,
      shiftNumber: 1,
      remainingTimeMs: 0,
      randomSeed: this.randomSeed,
      blueDeliveries: this.world?.deliveries.blue ?? 0,
      redDeliveries: this.world?.deliveries.red ?? 0,
    };
  }

  private seatInfos(): SeatInfo[] {
    return this.seats.map((seat) => ({
      teamId: seat.teamId,
      action: seat.action,
      occupied: seat.occupantId !== null,
      ready: seat.ready,
      reserved: seat.reservedUntilTick !== null,
    }));
  }

  // The durable, synchronized view broadcast to clients (~20 Hz). Small and read-only.
  getSnapshot(): MatchSnapshot {
    const world = this.world;
    const couriers: NetworkCourierState[] = [];
    const packages: NetworkPackageState[] = [];
    const vehicles: NetworkVehicleState[] = [];

    if (world !== null) {
      for (const teamId of TEAM_IDS) {
        const courier = world.couriers[teamId];
        couriers.push({
          teamId,
          x: courier.x,
          y: courier.y,
          velocityX: courier.velocityX,
          velocityY: courier.velocityY,
          facing: courier.facing,
          animation: "idle",
          ...(courier.carriedPackageId === null
            ? {}
            : { carriedPackageId: courier.carriedPackageId }),
        });
      }
      for (const pkg of world.packages) {
        packages.push({
          id: pkg.id,
          definitionId: pkg.definitionId,
          lifecycleState: pkg.lifecycleState,
          x: pkg.x,
          y: pkg.y,
          velocityX: pkg.velocityX,
          velocityY: pkg.velocityY,
          condition: pkg.condition,
          ...(pkg.carriedByTeamId === null ? {} : { carriedByTeamId: pkg.carriedByTeamId }),
        });
      }
      for (const vehicle of world.traffic.vehicles) {
        vehicles.push({
          id: vehicle.id,
          type: vehicle.type,
          x: vehicle.x,
          y: vehicle.y,
          width: vehicle.width,
          height: vehicle.height,
          velocityX: vehicle.velocityX,
        });
      }
    }

    return {
      match: this.matchState(),
      couriers,
      packages,
      vehicles,
      crossing: { phase: world?.crossing.phase ?? "idle" },
      seats: this.seatInfos(),
    };
  }
}
