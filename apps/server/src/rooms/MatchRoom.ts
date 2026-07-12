import { Room, type Client } from "colyseus";
import { NETWORK_PATCHES_PER_SECOND } from "@parcel-panic/config";
import type { LevelDefinition } from "@parcel-panic/levels";
import { MESSAGE_TYPES, type InputChangedMessage, type ReadyMessage } from "@parcel-panic/protocol";
import { FIXED_DT_MS, type GameWorldConfig } from "@parcel-panic/simulation";
import { MAX_ACTIVE_PLAYERS } from "./constants.js";
import { MatchController, generateRoomCode } from "./MatchController.js";

interface MatchRoomOptions {
  readonly level: LevelDefinition;
}

interface JoinOptions {
  readonly reconnectToken?: string;
}

const SNAPSHOT_INTERVAL_MS = 1000 / NETWORK_PATCHES_PER_SECOND;

// Stable numeric seed from the unique room id, so each room gets a distinct code.
function seedFromRoomId(roomId: string): number {
  let hash = 0;
  for (let i = 0; i < roomId.length; i += 1) {
    hash = (Math.imul(hash, 31) + roomId.charCodeAt(i)) | 0;
  }
  return hash >>> 0;
}

function configFromLevel(level: LevelDefinition): GameWorldConfig {
  return {
    staticRects: level.staticRects,
    deliveryZones: level.deliveryZones,
    depotPosition: level.depotPosition,
    trafficLanes: level.trafficLanes,
    safePavementMarkers: level.safePavementMarkers,
    protectedZones: level.protectedZones,
    randomSeed: level.randomSeed,
    ...(level.crossing === undefined ? {} : { crossing: level.crossing }),
  };
}

// Thin Colyseus adapter over MatchController. It owns transport concerns only: message
// routing, the fixed-step simulation interval, and broadcasting snapshots. All gameplay and
// room rules (validation, ownership, reconnection, authority) live in the controller.
export class MatchRoom extends Room {
  override maxClients = MAX_ACTIVE_PLAYERS;
  private controller!: MatchController;
  private snapshotAccumulatorMs = 0;

  override onCreate(options: MatchRoomOptions): void {
    const controller = new MatchController({
      config: configFromLevel(options.level),
      spawnPoints: options.level.spawnPoints,
      roomCode: generateRoomCode(seedFromRoomId(this.roomId)),
      randomSeed: options.level.randomSeed,
      ...(options.level.startingPackageDefinitionId === undefined
        ? {}
        : { startingPackageDefinitionId: options.level.startingPackageDefinitionId }),
    });
    this.controller = controller;
    void this.setMetadata({ roomCode: controller.roomCode });

    this.onMessage(MESSAGE_TYPES.input, (client, message: InputChangedMessage) => {
      controller.applyInput(client.sessionId, message);
    });
    this.onMessage(MESSAGE_TYPES.ready, (client, message: ReadyMessage) => {
      controller.setReady(client.sessionId, message.ready);
    });
    this.onMessage(MESSAGE_TYPES.start, (client) => {
      controller.start(client.sessionId);
    });

    this.setSimulationInterval((deltaMs) => this.update(deltaMs), FIXED_DT_MS);
  }

  override onJoin(client: Client, options?: JoinOptions): void {
    const result =
      options?.reconnectToken !== undefined
        ? this.controller.reconnect(options.reconnectToken, client.sessionId)
        : this.controller.join(client.sessionId);
    if (!result.accepted) {
      // Rejecting here (e.g. a ninth player, or an invalid token) fails the client's join.
      throw new Error(result.reason ?? "join-rejected");
    }
    client.send("seat", {
      seat: result.seat,
      reconnectToken: result.reconnectToken,
      isHost: result.isHost ?? false,
      roomCode: this.controller.roomCode,
    });
    client.send(MESSAGE_TYPES.snapshot, this.controller.getSnapshot());
  }

  override onLeave(client: Client): void {
    this.controller.leave(client.sessionId);
  }

  private update(deltaMs: number): void {
    this.controller.step();
    this.snapshotAccumulatorMs += deltaMs;
    if (this.snapshotAccumulatorMs >= SNAPSHOT_INTERVAL_MS) {
      this.snapshotAccumulatorMs = 0;
      this.broadcast(MESSAGE_TYPES.snapshot, this.controller.getSnapshot());
    }
  }
}
