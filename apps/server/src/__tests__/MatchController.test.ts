import { describe, expect, it } from "vitest";
import type { GameWorldConfig, TeamRecord } from "@parcel-panic/simulation";
import type { InputAction, InputChangedMessage } from "@parcel-panic/protocol";
import { MatchController, generateRoomCode } from "../rooms/MatchController.js";
import { MAX_INPUT_MESSAGES_PER_SECOND, RECONNECT_WINDOW_TICKS } from "../rooms/constants.js";

const FLOOR_Y = 480;

function makeConfig(): GameWorldConfig {
  return {
    staticRects: [{ x: 0, y: FLOOR_Y, width: 960, height: 60 }],
    deliveryZones: [
      { teamId: "blue", rect: { x: 80, y: 420, width: 140, height: 70 } },
      { teamId: "red", rect: { x: 820, y: 420, width: 90, height: 60 } },
    ],
    depotPosition: { x: 130, y: 440 }, // inside the blue delivery zone, for the score test
    trafficLanes: [],
    safePavementMarkers: [],
    protectedZones: [],
    randomSeed: 0,
  };
}

function makeController(): MatchController {
  const spawnPoints: TeamRecord<{ x: number; y: number }> = {
    blue: { x: 110, y: FLOOR_Y - 64 }, // standing in the blue delivery zone, over the depot
    red: { x: 820, y: FLOOR_Y - 64 },
  };
  return new MatchController({
    config: makeConfig(),
    spawnPoints,
    roomCode: "ABCDEF",
    randomSeed: 0,
  });
}

// The eight seats are filled in this order.
const SESSION_IDS = ["b1", "b2", "b3", "b4", "r1", "r2", "r3", "r4"];

function joinAll(controller: MatchController): void {
  for (const id of SESSION_IDS) {
    const result = controller.join(id);
    expect(result.accepted).toBe(true);
  }
}

function readyAndStart(controller: MatchController): void {
  for (const id of SESSION_IDS) controller.setReady(id, true);
  const started = controller.start("b1");
  expect(started.started).toBe(true);
}

function inputMsg(action: InputAction, pressed: boolean, sequence: number): InputChangedMessage {
  return { action, pressed, sequence, clientTimeMs: 0 };
}

describe("MatchController join / assignment", () => {
  it("assigns two teams of four, one unique action per player, and a host", () => {
    const controller = makeController();
    const results = SESSION_IDS.map((id) => controller.join(id));

    expect(results.every((r) => r.accepted)).toBe(true);
    expect(results[0]!.isHost).toBe(true);
    expect(results.slice(1).every((r) => r.isHost === false)).toBe(true);

    const blue = results.slice(0, 4).map((r) => r.seat!);
    const red = results.slice(4, 8).map((r) => r.seat!);
    expect(blue.every((s) => s.teamId === "blue")).toBe(true);
    expect(red.every((s) => s.teamId === "red")).toBe(true);

    const actions: InputAction[] = ["left", "right", "jump", "action"];
    expect(new Set(blue.map((s) => s.action))).toEqual(new Set(actions));
    expect(new Set(red.map((s) => s.action))).toEqual(new Set(actions));

    // Each player received a distinct reconnection token.
    expect(new Set(results.map((r) => r.reconnectToken)).size).toBe(8);
  });

  it("rejects the ninth player", () => {
    const controller = makeController();
    joinAll(controller);
    const ninth = controller.join("intruder");
    expect(ninth.accepted).toBe(false);
    expect(ninth.reason).toBe("room-full");
  });

  it("rejects a duplicate join from the same session", () => {
    const controller = makeController();
    controller.join("b1");
    expect(controller.join("b1").accepted).toBe(false);
  });
});

describe("MatchController ready / start", () => {
  it("only starts when the host presses start with both teams full and ready", () => {
    const controller = makeController();
    joinAll(controller);

    expect(controller.start("b2").reason).toBe("not-host"); // non-host
    expect(controller.start("b1").reason).toBe("not-ready"); // nobody ready yet

    for (const id of SESSION_IDS) controller.setReady(id, true);
    expect(controller.start("b1").started).toBe(true);
    expect(controller.getPhase()).toBe("inProgress");
  });

  it("does not start when a team is not full", () => {
    const controller = makeController();
    for (const id of SESSION_IDS.slice(0, 7)) controller.join(id);
    for (const id of SESSION_IDS.slice(0, 7)) controller.setReady(id, true);
    expect(controller.start("b1").reason).toBe("teams-not-full");
  });
});

describe("MatchController input validation", () => {
  it("accepts a player's own action and drives the simulation", () => {
    const controller = makeController();
    joinAll(controller);
    readyAndStart(controller);

    // b1 owns blue "left".
    expect(controller.applyInput("b1", inputMsg("left", true, 1)).accepted).toBe(true);
    controller.step();
    const blue = controller.getSnapshot().couriers.find((c) => c.teamId === "blue")!;
    expect(blue.velocityX).toBeLessThan(0); // accelerating left
  });

  it("rejects an action the player does not own", () => {
    const controller = makeController();
    joinAll(controller);
    readyAndStart(controller);
    const result = controller.applyInput("b1", inputMsg("jump", true, 1)); // b1 owns "left"
    expect(result.accepted).toBe(false);
    expect(result.reason).toBe("not-owner");
  });

  it("rejects input before the match is in progress", () => {
    const controller = makeController();
    joinAll(controller);
    const result = controller.applyInput("b1", inputMsg("left", true, 1));
    expect(result.reason).toBe("wrong-phase");
  });

  it("rejects stale or duplicated sequences", () => {
    const controller = makeController();
    joinAll(controller);
    readyAndStart(controller);
    expect(controller.applyInput("b1", inputMsg("left", true, 5)).accepted).toBe(true);
    expect(controller.applyInput("b1", inputMsg("left", false, 5)).reason).toBe("stale-sequence");
    expect(controller.applyInput("b1", inputMsg("left", false, 3)).reason).toBe("stale-sequence");
  });

  it("rate-limits a flood of input messages within one window", () => {
    const controller = makeController();
    joinAll(controller);
    readyAndStart(controller);
    let accepted = 0;
    for (let seq = 1; seq <= MAX_INPUT_MESSAGES_PER_SECOND + 5; seq += 1) {
      if (controller.applyInput("b1", inputMsg("left", seq % 2 === 1, seq)).accepted) accepted += 1;
    }
    expect(accepted).toBe(MAX_INPUT_MESSAGES_PER_SECOND);
  });

  it("cannot set scores directly (only input/ready/start are accepted, and only owned input)", () => {
    const controller = makeController();
    joinAll(controller);
    readyAndStart(controller);
    // There is no score message; the only client input is validated per-owner and never sets score.
    controller.applyInput("b1", inputMsg("left", true, 1));
    controller.step();
    expect(controller.getSnapshot().match.blueDeliveries).toBe(0);
  });
});

describe("MatchController disconnect / reconnect", () => {
  it("reserves the seat and releases held inputs on disconnect", () => {
    const controller = makeController();
    joinAll(controller);
    readyAndStart(controller);

    controller.applyInput("b1", inputMsg("left", true, 1));
    controller.step();
    const v1 = controller.getSnapshot().couriers.find((c) => c.teamId === "blue")!.velocityX;
    controller.step();
    const v2 = controller.getSnapshot().couriers.find((c) => c.teamId === "blue")!.velocityX;
    expect(v2).toBeLessThan(v1); // still held -> accelerating left

    controller.leave("b1");
    controller.step();
    const v3 = controller.getSnapshot().couriers.find((c) => c.teamId === "blue")!.velocityX;
    expect(v3).toBeGreaterThan(v2); // input released -> friction, no longer accelerating

    const blueLeftSeat = controller
      .getSnapshot()
      .seats.find((s) => s.teamId === "blue" && s.action === "left")!;
    expect(blueLeftSeat.occupied).toBe(false);
    expect(blueLeftSeat.reserved).toBe(true);
  });

  it("lets a disconnected player reclaim its seat with the reconnection token", () => {
    const controller = makeController();
    const join = controller.join("b1");
    for (const id of SESSION_IDS.slice(1)) controller.join(id);
    const token = join.reconnectToken!;

    controller.leave("b1");
    // A fresh player cannot take the reserved seat.
    expect(controller.join("late").accepted).toBe(false);
    // Wrong token is rejected.
    expect(controller.reconnect("not-a-token", "b1b").accepted).toBe(false);
    // Correct token reclaims the same seat.
    const back = controller.reconnect(token, "b1-reconnected");
    expect(back.accepted).toBe(true);
    expect(back.seat).toEqual({ teamId: "blue", action: "left" });
  });

  it("frees a reserved seat once the reconnection window elapses", () => {
    const controller = makeController();
    joinAll(controller);
    controller.leave("b1");
    for (let i = 0; i < RECONNECT_WINDOW_TICKS + 1; i += 1) controller.step();
    // The seat is now free, so a new player can take it.
    const late = controller.join("late");
    expect(late.accepted).toBe(true);
    expect(late.seat).toEqual({ teamId: "blue", action: "left" });
  });
});

describe("MatchController score synchronization", () => {
  it("counts an authoritative delivery and exposes it in the snapshot", () => {
    const controller = makeController();
    joinAll(controller);
    readyAndStart(controller);

    // b4 owns blue "action". Pick up the depot package, then release inside the zone to deliver.
    expect(controller.applyInput("b4", inputMsg("action", true, 1)).accepted).toBe(true);
    controller.step();
    expect(controller.applyInput("b4", inputMsg("action", false, 2)).accepted).toBe(true);
    controller.step();

    expect(controller.getSnapshot().match.blueDeliveries).toBe(1);
    expect(controller.getSnapshot().match.redDeliveries).toBe(0);
  });
});

describe("generateRoomCode", () => {
  it("is deterministic for a seed and produces a six-character code", () => {
    expect(generateRoomCode(42)).toBe(generateRoomCode(42));
    expect(generateRoomCode(42)).toHaveLength(6);
    expect(generateRoomCode(1)).not.toBe(generateRoomCode(2));
  });
});
