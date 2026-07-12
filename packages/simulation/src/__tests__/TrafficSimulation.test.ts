import { describe, expect, it } from "vitest";
import type { TeamInputState, TeamRecord } from "@parcel-panic/protocol";
import { createRng } from "../Rng.js";
import {
  VEHICLE_DEFINITIONS,
  createTrafficState,
  stepTraffic,
  type TrafficLane,
  type TrafficState,
  type VehicleBody,
  type VehicleType,
} from "../TrafficSimulation.js";
import {
  createInitialWorldState,
  stepGameWorld,
  type GameWorldConfig,
  type GameWorldState,
} from "../GameSimulation.js";
import { STUN_DURATION_TICKS } from "../constants.js";

const DT = 1 / 60;
const FLOOR_Y = 480;
const ROAD_LENGTH = 960;

const STRAIGHT_LANE: TrafficLane = {
  id: "lane",
  path: [
    { x: 0, y: FLOOR_Y },
    { x: ROAD_LENGTH, y: FLOOR_Y },
  ],
  minSpawnIntervalTicks: 40,
  maxSpawnIntervalTicks: 80,
};

// A lane that never auto-spawns, so tests can inject one vehicle and control it.
const QUIET_LANE: TrafficLane = {
  id: "hit",
  path: [
    { x: 0, y: FLOOR_Y },
    { x: ROAD_LENGTH, y: FLOOR_Y },
  ],
  minSpawnIntervalTicks: 100000,
  maxSpawnIntervalTicks: 100000,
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

function holdLeftBlue(): TeamRecord<TeamInputState> {
  return { ...idle(), blue: { ...idle().blue, left: true } };
}

// Build a vehicle on the straight quiet lane at the given progress (0..1).
function makeVehicle(type: VehicleType, progress: number, laneId = "hit"): VehicleBody {
  const def = VEHICLE_DEFINITIONS[type];
  const centerX = progress * ROAD_LENGTH;
  return {
    id: `veh-${type}`,
    laneId,
    type,
    pathProgress: progress,
    x: centerX - def.width / 2,
    y: FLOOR_Y - def.height,
    width: def.width,
    height: def.height,
    velocityX: def.speedPxPerS,
  };
}

function collisionConfig(): GameWorldConfig {
  return {
    staticRects: [{ x: 0, y: FLOOR_Y, width: ROAD_LENGTH, height: 60 }],
    deliveryZones: [
      { teamId: "blue", rect: { x: 10, y: 420, width: 90, height: 60 } },
      { teamId: "red", rect: { x: 860, y: 420, width: 90, height: 60 } },
    ],
    depotPosition: { x: 460, y: 420 },
    trafficLanes: [QUIET_LANE],
    safePavementMarkers: [
      { x: 120, y: FLOOR_Y },
      { x: 840, y: FLOOR_Y },
    ],
    randomSeed: 0,
  };
}

// A world where the blue courier stands on the road, overlapping the given vehicle.
function worldWithVehicle(
  cfg: GameWorldConfig,
  vehicle: VehicleBody,
  courierOverrides: Partial<GameWorldState["couriers"]["blue"]> = {},
): GameWorldState {
  const base = createInitialWorldState(cfg, {
    blue: { x: 400, y: FLOOR_Y - 64 },
    red: { x: 820, y: FLOOR_Y - 64 },
  });
  return {
    ...base,
    couriers: {
      ...base.couriers,
      blue: { ...base.couriers.blue, grounded: true, ...courierOverrides },
    },
    traffic: { ...base.traffic, vehicles: [vehicle] },
  };
}

function runTraffic(seed: number, lanes: readonly TrafficLane[], ticks: number): TrafficState {
  let state = createTrafficState(lanes, createRng(seed));
  for (let i = 0; i < ticks; i += 1) {
    state = stepTraffic(state, lanes, DT);
  }
  return state;
}

function serializeTraffic(state: TrafficState): string {
  const vehicles = state.vehicles
    .map((v) => `${v.id}:${v.type}:${v.pathProgress.toFixed(5)}`)
    .sort();
  return `serial${state.nextVehicleSerial}|[${vehicles.join(",")}]`;
}

describe("traffic spawning", () => {
  it("spawns vehicles deterministically from a seed", () => {
    const runA = runTraffic(7, [STRAIGHT_LANE], 400);
    const runB = runTraffic(7, [STRAIGHT_LANE], 400);

    expect(runA.nextVehicleSerial).toBeGreaterThan(0); // vehicles actually spawned
    expect(serializeTraffic(runA)).toBe(serializeTraffic(runB)); // same seed -> identical
    for (const vehicle of runA.vehicles) {
      expect(["car", "van", "truck"]).toContain(vehicle.type);
    }

    const runDifferentSeed = runTraffic(9999, [STRAIGHT_LANE], 400);
    expect(serializeTraffic(runDifferentSeed)).not.toBe(serializeTraffic(runA));
  });
});

describe("vehicle path progress", () => {
  it("advances progress and position each tick, then despawns past the lane end", () => {
    const lane: TrafficLane = {
      id: "L",
      path: [
        { x: 0, y: FLOOR_Y },
        { x: 600, y: FLOOR_Y },
      ],
      minSpawnIntervalTicks: 100000,
      maxSpawnIntervalTicks: 100000,
    };
    const car = VEHICLE_DEFINITIONS.car;
    const start: VehicleBody = {
      id: "veh-0",
      laneId: "L",
      type: "car",
      pathProgress: 0,
      x: -car.width / 2,
      y: FLOOR_Y - car.height,
      width: car.width,
      height: car.height,
      velocityX: car.speedPxPerS,
    };
    const base: TrafficState = {
      ...createTrafficState([lane], createRng(0)),
      vehicles: [start],
      nextVehicleSerial: 1,
    };

    const stepped = stepTraffic(base, [lane], DT);
    const moved = stepped.vehicles[0]!;
    expect(moved.pathProgress).toBeCloseTo((car.speedPxPerS * DT) / 600, 6);
    expect(moved.x).toBeGreaterThan(start.x);

    let current = base;
    for (let i = 0; i < 10000 && current.vehicles.length > 0; i += 1) {
      current = stepTraffic(current, [lane], DT);
    }
    expect(current.vehicles.length).toBe(0);
  });
});

describe("courier-vehicle collision", () => {
  it("stuns the courier and applies a knockback impulse", () => {
    const cfg = collisionConfig();
    const world = worldWithVehicle(cfg, makeVehicle("van", 420 / ROAD_LENGTH));
    const next = stepGameWorld(world, idle(), cfg, DT);
    const blue = next.couriers.blue;

    expect(blue.stunnedUntilTick).toBe(world.tick + STUN_DURATION_TICKS);
    expect(blue.velocityX).toBeGreaterThan(0); // van travels east -> pushed east
    expect(blue.velocityY).toBeLessThan(0); // knocked upward
  });

  it("does not displace the vehicle (couriers never move vehicles)", () => {
    const cfg = collisionConfig();
    const world = worldWithVehicle(cfg, makeVehicle("van", 420 / ROAD_LENGTH));
    const next = stepGameWorld(world, idle(), cfg, DT);
    const trafficOnly = stepTraffic(world.traffic, cfg.trafficLanes, DT);

    expect(next.traffic.vehicles[0]?.pathProgress).toBeCloseTo(
      trafficOnly.vehicles[0]!.pathProgress,
      10,
    );
    expect(next.traffic.vehicles[0]?.x).toBeCloseTo(trafficOnly.vehicles[0]!.x, 10);
  });

  it("drops the carried package on collision", () => {
    const cfg = collisionConfig();
    const base = worldWithVehicle(cfg, makeVehicle("van", 420 / ROAD_LENGTH), {
      carriedPackageId: "package-1",
    });
    const world: GameWorldState = {
      ...base,
      packages: [{ ...base.packages[0]!, lifecycleState: "carried", carriedByTeamId: "blue" }],
    };

    const next = stepGameWorld(world, idle(), cfg, DT);
    expect(next.couriers.blue.carriedPackageId).toBeNull();
    expect(next.packages[0]?.lifecycleState).toBe("grounded");
    expect(next.packages[0]?.carriedByTeamId).toBeNull();
  });

  it("stays stunned for the stun duration and ignores movement input while stunned", () => {
    const cfg = collisionConfig();
    let world = worldWithVehicle(cfg, makeVehicle("van", 420 / ROAD_LENGTH));
    world = stepGameWorld(world, idle(), cfg, DT); // collision on tick 0
    expect(world.couriers.blue.stunnedUntilTick).toBe(STUN_DURATION_TICKS);

    // Remove the vehicle so a lingering overlap cannot re-stun during the window.
    world = { ...world, traffic: { ...world.traffic, vehicles: [] } };

    // The eastward impulse decays toward zero; holding LEFT must be ignored while stunned,
    // so velocityX never turns negative.
    while (world.tick < STUN_DURATION_TICKS) {
      world = stepGameWorld(world, holdLeftBlue(), cfg, DT);
      if (world.tick < STUN_DURATION_TICKS) {
        expect(world.couriers.blue.velocityX).toBeGreaterThanOrEqual(0);
      }
    }
    expect(world.tick).toBe(STUN_DURATION_TICKS);

    // Stun has expired: LEFT now takes effect.
    const afterInput = stepGameWorld(world, holdLeftBlue(), cfg, DT);
    expect(afterInput.couriers.blue.velocityX).toBeLessThan(0);
  });

  it("returns the courier to the nearest safe pavement marker on a severe (car) collision", () => {
    const cfg = collisionConfig(); // markers at x=120 and x=840; courier centre is x=420
    const world = worldWithVehicle(cfg, makeVehicle("car", 400 / ROAD_LENGTH));
    const next = stepGameWorld(world, idle(), cfg, DT);
    const blue = next.couriers.blue;

    expect(blue.x).toBeCloseTo(120 - blue.width / 2, 5); // nearest marker is x=120
    expect(blue.y).toBeCloseTo(FLOOR_Y - blue.height, 5);
    expect(blue.velocityX).toBe(0);
    expect(blue.velocityY).toBe(0);
    expect(blue.stunnedUntilTick).toBe(STUN_DURATION_TICKS);
  });
});

describe("traffic replay determinism", () => {
  function replayConfig(): GameWorldConfig {
    return {
      staticRects: [{ x: 0, y: FLOOR_Y, width: ROAD_LENGTH, height: 60 }],
      deliveryZones: [
        { teamId: "blue", rect: { x: 10, y: 420, width: 90, height: 60 } },
        { teamId: "red", rect: { x: 860, y: 420, width: 90, height: 60 } },
      ],
      depotPosition: { x: 460, y: 420 },
      trafficLanes: [
        STRAIGHT_LANE,
        {
          id: "westbound",
          path: [
            { x: ROAD_LENGTH, y: 470 },
            { x: 0, y: 470 },
          ],
          minSpawnIntervalTicks: 40,
          maxSpawnIntervalTicks: 80,
        },
      ],
      safePavementMarkers: [
        { x: 120, y: FLOOR_Y },
        { x: 840, y: FLOOR_Y },
      ],
      randomSeed: 20260712,
    };
  }

  function hashWorld(world: GameWorldState): string {
    const couriers = (["blue", "red"] as const).map((team) => {
      const c = world.couriers[team];
      return `${team}:${c.x.toFixed(3)},${c.y.toFixed(3)},${c.velocityX.toFixed(3)},${c.velocityY.toFixed(3)},${c.stunnedUntilTick},${c.carriedPackageId}`;
    });
    const vehicles = world.traffic.vehicles
      .map((v) => `${v.id}:${v.type}:${v.pathProgress.toFixed(5)}`)
      .sort();
    return `t${world.tick}|${couriers.join("|")}|veh[${vehicles.join(",")}]|serial${world.traffic.nextVehicleSerial}|seed${world.traffic.rng.seed}|d${world.deliveries.blue},${world.deliveries.red}`;
  }

  function replay(): GameWorldState {
    const cfg = replayConfig();
    let world = createInitialWorldState(cfg, {
      blue: { x: 80, y: 400 },
      red: { x: 820, y: 400 },
    });
    for (let i = 0; i < 600; i += 1) {
      world = stepGameWorld(world, idle(), cfg, DT);
    }
    return world;
  }

  it("produces an identical final state hash across independent replays", () => {
    expect(hashWorld(replay())).toBe(hashWorld(replay()));
  });

  it("actually spawns traffic during the replay", () => {
    expect(replay().traffic.nextVehicleSerial).toBeGreaterThan(0);
  });
});
