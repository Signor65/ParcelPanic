import { describe, expect, it } from "vitest";
import type { TeamInputState, TeamRecord } from "@parcel-panic/protocol";
import {
  createInitialWorldState,
  stepGameWorld,
  type GameWorldConfig,
  type GameWorldState,
} from "../GameSimulation.js";
import {
  createCrossingState,
  laneStopLine,
  pressCrossingButton,
  stepCrossing,
  type CrossingDefinition,
  type CrossingState,
} from "../CrossingSimulation.js";
import { VEHICLE_DEFINITIONS, type TrafficLane, type VehicleBody } from "../TrafficSimulation.js";
import { placePackageOnGround } from "../PackageSimulation.js";
import { rectsIntersect } from "../collision/aabb.js";

const DT = 1 / 60;
const FLOOR_Y = 480;
const ROAD_LENGTH = 960;

const EAST_LANE: TrafficLane = {
  id: "east",
  path: [
    { x: 0, y: FLOOR_Y },
    { x: ROAD_LENGTH, y: FLOOR_Y },
  ],
  minSpawnIntervalTicks: 100000, // effectively no auto-spawn; tests inject vehicles
  maxSpawnIntervalTicks: 100000,
};

const CROSSING: CrossingDefinition = {
  id: "x",
  zone: { x: 440, y: 440, width: 80, height: 50 },
  button: { x: 430, y: 448 },
  walkDurationTicks: 10,
  warningDurationTicks: 5,
  cooldownTicks: 8,
};

function idle(): TeamRecord<TeamInputState> {
  const base: TeamInputState = {
    left: false,
    right: false,
    jumpPressedThisTick: false,
    actionPressedThisTick: false,
    actionReleasedThisTick: false,
    actionHeldDurationMs: 0,
  };
  return { blue: base, red: base };
}

function pressBlue(): TeamRecord<TeamInputState> {
  return { ...idle(), blue: { ...idle().blue, actionPressedThisTick: true } };
}

function crossingConfig(): GameWorldConfig {
  return {
    staticRects: [{ x: 0, y: FLOOR_Y, width: ROAD_LENGTH, height: 60 }],
    deliveryZones: [
      { teamId: "blue", rect: { x: 10, y: 420, width: 90, height: 60 } },
      { teamId: "red", rect: { x: 860, y: 420, width: 90, height: 60 } },
    ],
    depotPosition: { x: 200, y: 420 }, // far from the button so pickup never pre-empts it
    trafficLanes: [EAST_LANE],
    safePavementMarkers: [{ x: 120, y: FLOOR_Y }],
    randomSeed: 0,
    crossing: CROSSING,
  };
}

// Blue courier standing at the button; red parked out of the way.
function worldAtButton(cfg: GameWorldConfig): GameWorldState {
  const base = createInitialWorldState(cfg, {
    blue: { x: 410, y: FLOOR_Y - 64 }, // centre x=430, centre y=448 -> on the button
    red: { x: 900, y: FLOOR_Y - 64 },
  });
  return {
    ...base,
    couriers: { ...base.couriers, blue: { ...base.couriers.blue, grounded: true } },
  };
}

// A red world with couriers parked away from the road, for isolating traffic behaviour.
function forcedRedWorld(cfg: GameWorldConfig): GameWorldState {
  const base = createInitialWorldState(cfg, {
    blue: { x: 60, y: FLOOR_Y - 64 },
    red: { x: 900, y: FLOOR_Y - 64 },
  });
  return { ...base, crossing: { phase: "walk", phaseEndsAtTick: 1_000_000, readyAtTick: 0 } };
}

function eastVehicle(id: string, type: "car" | "van" | "truck", progress: number): VehicleBody {
  const def = VEHICLE_DEFINITIONS[type];
  const centerX = progress * ROAD_LENGTH;
  return {
    id,
    laneId: "east",
    type,
    pathProgress: progress,
    x: centerX - def.width / 2,
    y: FLOOR_Y - def.height,
    width: def.width,
    height: def.height,
    velocityX: def.speedPxPerS,
  };
}

describe("crossing state machine (unit)", () => {
  it("starts a cycle from idle and rejects presses while running or on cooldown", () => {
    const idleState = createCrossingState();
    expect(pressCrossingButton(idleState, 0)?.phase).toBe("clearing");

    expect(
      pressCrossingButton({ phase: "clearing", phaseEndsAtTick: 0, readyAtTick: 0 }, 0),
    ).toBeNull();
    expect(
      pressCrossingButton({ phase: "walk", phaseEndsAtTick: 10, readyAtTick: 0 }, 5),
    ).toBeNull();

    const onCooldown: CrossingState = { phase: "idle", phaseEndsAtTick: 0, readyAtTick: 50 };
    expect(pressCrossingButton(onCooldown, 49)).toBeNull();
    expect(pressCrossingButton(onCooldown, 50)?.phase).toBe("clearing");
  });

  it("stays in clearing until the zone is clear, then enters walk", () => {
    const clearing: CrossingState = { phase: "clearing", phaseEndsAtTick: 0, readyAtTick: 0 };
    expect(stepCrossing(clearing, CROSSING, false, 5).phase).toBe("clearing");
    const walk = stepCrossing(clearing, CROSSING, true, 5);
    expect(walk.phase).toBe("walk");
    expect(walk.phaseEndsAtTick).toBe(5 + CROSSING.walkDurationTicks);
  });

  it("times walk and warning phases exactly, then arms the cooldown", () => {
    // Enter walk at tick 100.
    const walk = stepCrossing(
      { phase: "clearing", phaseEndsAtTick: 0, readyAtTick: 0 },
      CROSSING,
      true,
      100,
    );
    expect(walk.phaseEndsAtTick).toBe(110);
    expect(stepCrossing(walk, CROSSING, true, 109).phase).toBe("walk"); // one tick before end
    const warning = stepCrossing(walk, CROSSING, true, 110); // exactly at end
    expect(warning.phase).toBe("warning");
    expect(warning.phaseEndsAtTick).toBe(115);

    expect(stepCrossing(warning, CROSSING, true, 114).phase).toBe("warning");
    const idleAgain = stepCrossing(warning, CROSSING, true, 115);
    expect(idleAgain.phase).toBe("idle");
    expect(idleAgain.readyAtTick).toBe(115 + CROSSING.cooldownTicks);
  });

  it("computes a lane stop line at the near crossing edge and rejects lanes off the crossing", () => {
    const east = laneStopLine(EAST_LANE, CROSSING.zone);
    expect(east).not.toBeNull();
    expect(east?.nearEdgeX).toBe(CROSSING.zone.x); // left edge for an eastbound lane
    expect(east?.directionX).toBe(1);

    const west: TrafficLane = {
      id: "west",
      path: [
        { x: ROAD_LENGTH, y: 470 },
        { x: 0, y: 470 },
      ],
      minSpawnIntervalTicks: 1,
      maxSpawnIntervalTicks: 1,
    };
    const westLine = laneStopLine(west, CROSSING.zone);
    expect(westLine?.nearEdgeX).toBe(CROSSING.zone.x + CROSSING.zone.width); // right edge
    expect(westLine?.directionX).toBe(-1);

    expect(laneStopLine(EAST_LANE, { x: 2000, y: 0, width: 10, height: 10 })).toBeNull();
  });
});

describe("crossing button press (integration)", () => {
  it("starts the cycle when the action player presses in range", () => {
    const cfg = crossingConfig();
    const next = stepGameWorld(worldAtButton(cfg), pressBlue(), cfg, DT);
    // No vehicles, so clearing resolves to walk on the same tick.
    expect(next.crossing.phase).toBe("walk");
  });

  it("does nothing when the courier is out of button range", () => {
    const cfg = crossingConfig();
    const base = createInitialWorldState(cfg, {
      blue: { x: 700, y: FLOOR_Y - 64 }, // far from the button
      red: { x: 900, y: FLOOR_Y - 64 },
    });
    const world = {
      ...base,
      couriers: { ...base.couriers, blue: { ...base.couriers.blue, grounded: true } },
    };
    const next = stepGameWorld(world, pressBlue(), cfg, DT);
    expect(next.crossing.phase).toBe("idle");
  });

  it("prioritises pickup over the button (deterministic action target)", () => {
    const cfg = crossingConfig();
    const atButton = worldAtButton(cfg);
    // A grounded package within pickup range of the courier, on the button.
    const world: GameWorldState = {
      ...atButton,
      packages: [placePackageOnGround(atButton.packages[0]!, 430, FLOOR_Y)],
    };
    const next = stepGameWorld(world, pressBlue(), cfg, DT);
    expect(next.couriers.blue.carriedPackageId).toBe("package-1"); // picked up
    expect(next.crossing.phase).toBe("idle"); // button not pressed
  });

  it("completes a full cycle back to idle, then honours the cooldown", () => {
    const cfg = crossingConfig();
    let world = stepGameWorld(worldAtButton(cfg), pressBlue(), cfg, DT);
    expect(world.crossing.phase).toBe("walk");

    const phasesSeen: string[] = [world.crossing.phase];
    for (let i = 0; i < 100 && world.crossing.phase !== "idle"; i += 1) {
      world = stepGameWorld(world, idle(), cfg, DT);
      if (phasesSeen[phasesSeen.length - 1] !== world.crossing.phase) {
        phasesSeen.push(world.crossing.phase);
      }
    }
    expect(phasesSeen).toEqual(["walk", "warning", "idle"]);

    // Immediately pressing again is rejected until the cooldown elapses.
    const readyAtTick = world.crossing.readyAtTick;
    expect(world.tick).toBeLessThan(readyAtTick);
    const tooSoon = stepGameWorld(
      { ...world, couriers: worldAtButton(cfg).couriers },
      pressBlue(),
      cfg,
      DT,
    );
    expect(tooSoon.crossing.phase).toBe("idle");
  });
});

describe("crossing traffic control", () => {
  it("stops a new vehicle before the crossing while red, keeping it out of the zone", () => {
    const cfg = crossingConfig();
    let world = forcedRedWorld(cfg);
    world = { ...world, traffic: { ...world.traffic, vehicles: [eastVehicle("veh", "van", 0.4)] } };

    for (let i = 0; i < 60; i += 1) {
      world = stepGameWorld(world, idle(), cfg, DT);
    }

    const vehicle = world.traffic.vehicles.find((v) => v.id === "veh");
    expect(vehicle).toBeDefined();
    // Halted with its leading edge at the zone's near edge; the whole vehicle stays out.
    expect(vehicle!.x + vehicle!.width).toBeCloseTo(CROSSING.zone.x, 4);
    expect(
      rectsIntersect(CROSSING.zone, {
        x: vehicle!.x,
        y: vehicle!.y,
        width: vehicle!.width,
        height: vehicle!.height,
      }),
    ).toBe(false);
  });

  it("does not instantly stop a vehicle already inside the crossing; clearing waits for it", () => {
    const cfg = crossingConfig();
    let world = createInitialWorldState(cfg, {
      blue: { x: 60, y: FLOOR_Y - 64 },
      red: { x: 900, y: FLOOR_Y - 64 },
    });
    // Force the clearing phase with a van already inside the zone (centre x=480).
    world = {
      ...world,
      crossing: { phase: "clearing", phaseEndsAtTick: 0, readyAtTick: 0 },
      traffic: { ...world.traffic, vehicles: [eastVehicle("veh", "van", 0.5)] },
    };

    const afterOne = stepGameWorld(world, idle(), cfg, DT);
    expect(afterOne.crossing.phase).toBe("clearing"); // still occupied
    expect(afterOne.traffic.vehicles.find((v) => v.id === "veh")!.pathProgress).toBeGreaterThan(
      0.5,
    );

    let current = afterOne;
    for (let i = 0; i < 300 && current.crossing.phase === "clearing"; i += 1) {
      current = stepGameWorld(current, idle(), cfg, DT);
    }
    expect(current.crossing.phase).toBe("walk"); // vehicle drove clear, then walk began
  });
});

describe("crossing replay determinism", () => {
  function replay(): GameWorldState {
    const cfg = crossingConfig();
    let world = worldAtButton(cfg);
    for (let i = 0; i < 400; i += 1) {
      world = stepGameWorld(world, i === 3 ? pressBlue() : idle(), cfg, DT);
    }
    return world;
  }

  function hash(world: GameWorldState): string {
    const c = world.crossing;
    const vehicles = world.traffic.vehicles
      .map((v) => `${v.id}:${v.pathProgress.toFixed(5)}`)
      .sort()
      .join(",");
    return `t${world.tick}|${c.phase},${c.phaseEndsAtTick},${c.readyAtTick}|veh[${vehicles}]|serial${world.traffic.nextVehicleSerial}|seed${world.traffic.rng.seed}`;
  }

  it("produces an identical final state hash across independent replays", () => {
    expect(hash(replay())).toBe(hash(replay()));
  });

  it("actually exercises the crossing during the replay", () => {
    // The press at tick 3 must have driven the cycle; by tick 400 it has returned to idle
    // with the cooldown armed (readyAtTick > 0 proves a cycle completed).
    expect(replay().crossing.readyAtTick).toBeGreaterThan(0);
  });
});
