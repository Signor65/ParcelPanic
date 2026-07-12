import { describe, expect, it } from "vitest";
import type { TeamInputState, TeamRecord } from "@parcel-panic/protocol";
import {
  createInitialWorldState,
  stepGameWorld,
  type GameWorldConfig,
  type GameWorldState,
} from "../GameSimulation.js";
import {
  computeImpactDamage,
  conditionGradeFraction,
  createPackageBody,
  placePackageOnGround,
  stepThrownPackage,
  throwPackage,
} from "../PackageSimulation.js";
import { VEHICLE_DEFINITIONS, type VehicleBody } from "../TrafficSimulation.js";
import {
  DAMAGE_PER_IMPACT_SPEED,
  DAMAGE_SPEED_THRESHOLD_PX_PER_S,
  PACKAGE_RESPAWN_DELAY_TICKS,
} from "../constants.js";

const DT = 1 / 60;
const FLOOR_Y = 480;
const ROAD_LENGTH = 960;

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

function withBlue(overrides: Partial<TeamInputState>): TeamRecord<TeamInputState> {
  return { ...idle(), blue: { ...idle().blue, ...overrides } };
}

function baseConfig(): GameWorldConfig {
  return {
    staticRects: [{ x: 0, y: FLOOR_Y, width: ROAD_LENGTH, height: 60 }],
    deliveryZones: [
      { teamId: "blue", rect: { x: 10, y: 420, width: 120, height: 70 } },
      { teamId: "red", rect: { x: 860, y: 420, width: 90, height: 60 } },
    ],
    depotPosition: { x: 460, y: 420 },
    trafficLanes: [],
    safePavementMarkers: [],
    randomSeed: 0,
  };
}

function laneConfig(): GameWorldConfig {
  return {
    ...baseConfig(),
    trafficLanes: [
      {
        id: "east",
        path: [
          { x: 0, y: FLOOR_Y },
          { x: ROAD_LENGTH, y: FLOOR_Y },
        ],
        minSpawnIntervalTicks: 100000,
        maxSpawnIntervalTicks: 100000,
      },
    ],
    safePavementMarkers: [{ x: 120, y: FLOOR_Y }],
  };
}

function eastVehicle(type: "car" | "van" | "truck", progress: number): VehicleBody {
  const def = VEHICLE_DEFINITIONS[type];
  const centerX = progress * ROAD_LENGTH;
  return {
    id: `veh-${type}`,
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

// Blue courier carrying the given package definition.
function carryingWorld(
  definitionId: string,
  courierX: number,
  cfg: GameWorldConfig,
  extraCondition?: number,
): GameWorldState {
  const base = createInitialWorldState(
    cfg,
    { blue: { x: courierX, y: FLOOR_Y - 64 }, red: { x: 820, y: FLOOR_Y - 64 } },
    "package-1",
    definitionId,
  );
  return {
    ...base,
    couriers: {
      ...base.couriers,
      blue: { ...base.couriers.blue, grounded: true, carriedPackageId: "package-1" },
    },
    packages: [
      {
        ...base.packages[0]!,
        lifecycleState: "carried",
        carriedByTeamId: "blue",
        ...(extraCondition === undefined ? {} : { condition: extraCondition }),
      },
    ],
  };
}

describe("impact damage model (unit)", () => {
  it("scales damage by speed over the threshold and fragility; gentle impacts do none", () => {
    expect(computeImpactDamage(DAMAGE_SPEED_THRESHOLD_PX_PER_S, 2)).toBe(0);
    expect(computeImpactDamage(DAMAGE_SPEED_THRESHOLD_PX_PER_S - 40, 2)).toBe(0);

    const box = computeImpactDamage(300, 0.5);
    const cake = computeImpactDamage(300, 2);
    expect(box).toBeCloseTo(
      (300 - DAMAGE_SPEED_THRESHOLD_PX_PER_S) * DAMAGE_PER_IMPACT_SPEED * 0.5,
      5,
    );
    expect(cake).toBeGreaterThan(box); // more fragile takes more damage
  });

  it("grades condition into delivery-bonus fractions", () => {
    expect(conditionGradeFraction(100)).toBe(1);
    expect(conditionGradeFraction(90)).toBe(1);
    expect(conditionGradeFraction(89)).toBe(0.75);
    expect(conditionGradeFraction(70)).toBe(0.75);
    expect(conditionGradeFraction(69)).toBe(0.4);
    expect(conditionGradeFraction(40)).toBe(0.4);
    expect(conditionGradeFraction(39)).toBe(0.1);
    expect(conditionGradeFraction(1)).toBe(0.1);
    expect(conditionGradeFraction(0)).toBe(0);
  });
});

describe("placement and throw damage", () => {
  it("does not damage a gently placed package", () => {
    const placed = placePackageOnGround(createPackageBody("p", "standard-box", 0, 0), 100, FLOOR_Y);
    expect(placed.condition).toBe(100);
  });

  it("damages a thrown package when it lands", () => {
    let pkg = throwPackage(createPackageBody("p", "standard-box", 300, 400), 300, 400, 200, -300);
    for (let i = 0; i < 600 && pkg.lifecycleState === "thrown"; i += 1) {
      pkg = stepThrownPackage(pkg, DT, baseConfig().staticRects);
    }
    expect(pkg.condition).toBeLessThan(100);
  });
});

describe("vehicle impact damage", () => {
  it("substantially damages the carried package on a vehicle impact", () => {
    const cfg = laneConfig();
    const world: GameWorldState = {
      ...carryingWorld("standard-box", 400, cfg),
      traffic: {
        ...carryingWorld("standard-box", 400, cfg).traffic,
        vehicles: [eastVehicle("van", 420 / ROAD_LENGTH)],
      },
    };
    const next = stepGameWorld(world, idle(), cfg, DT);
    expect(next.couriers.blue.carriedPackageId).toBeNull(); // dropped
    expect(next.packages[0]!.condition).toBeLessThan(100); // damaged
    expect(next.packages[0]!.condition).toBeLessThan(90); // substantially
  });

  it("a car impact destroys a fragile cake", () => {
    const cfg = laneConfig();
    const world: GameWorldState = {
      ...carryingWorld("fragile-cake", 400, cfg),
      traffic: {
        ...carryingWorld("fragile-cake", 400, cfg).traffic,
        vehicles: [eastVehicle("car", 400 / ROAD_LENGTH)],
      },
    };
    const next = stepGameWorld(world, idle(), cfg, DT);
    expect(next.packages[0]!.lifecycleState).toBe("destroyed");
  });
});

describe("destruction and respawn", () => {
  it("destroys a package at zero condition and respawns it at the depot after the delay", () => {
    const cfg = baseConfig();
    const base = createInitialWorldState(cfg, {
      blue: { x: 60, y: FLOOR_Y - 64 },
      red: { x: 820, y: FLOOR_Y - 64 },
    });
    const world: GameWorldState = {
      ...base,
      packages: [{ ...base.packages[0]!, lifecycleState: "grounded", condition: 0 }],
    };

    const destroyed = stepGameWorld(world, idle(), cfg, DT);
    expect(destroyed.packages[0]!.lifecycleState).toBe("destroyed");
    expect(destroyed.packages[0]!.respawnAtTick).toBe(world.tick + PACKAGE_RESPAWN_DELAY_TICKS);

    let current = destroyed;
    for (
      let i = 0;
      i < PACKAGE_RESPAWN_DELAY_TICKS + 5 && current.packages[0]!.lifecycleState === "destroyed";
      i += 1
    ) {
      current = stepGameWorld(current, idle(), cfg, DT);
    }
    expect(current.packages[0]!.lifecycleState).toBe("atDepot");
    expect(current.packages[0]!.condition).toBe(100);
    expect(current.packages[0]!.x).toBe(cfg.depotPosition.x);
  });
});

describe("delivery condition scoring", () => {
  it("records the delivered condition and scores the condition bonus by grade", () => {
    const cfg = baseConfig();

    const pristine = stepGameWorld(
      carryingWorld("standard-box", 30, cfg, 95),
      withBlue({ actionReleasedThisTick: true, actionHeldDurationMs: 100 }),
      cfg,
      DT,
    );
    expect(pristine.deliveries.blue).toBe(1);
    expect(pristine.deliveryLog).toHaveLength(1);
    expect(pristine.deliveryLog[0]!.condition).toBe(95);
    expect(pristine.deliveryLog[0]!.conditionBonus).toBeCloseTo(10 * 1, 5); // box bonus 10, grade 1.0

    const questionable = stepGameWorld(
      carryingWorld("standard-box", 30, cfg, 50),
      withBlue({ actionReleasedThisTick: true, actionHeldDurationMs: 100 }),
      cfg,
      DT,
    );
    expect(questionable.deliveryLog[0]!.conditionBonus).toBeCloseTo(10 * 0.4, 5);

    const cake = stepGameWorld(
      carryingWorld("fragile-cake", 30, cfg, 100),
      withBlue({ actionReleasedThisTick: true, actionHeldDurationMs: 100 }),
      cfg,
      DT,
    );
    expect(cake.deliveryLog[0]!.definitionId).toBe("fragile-cake");
    expect(cake.deliveryLog[0]!.conditionBonus).toBeCloseTo(50 * 1, 5); // cake bonus 50
  });
});

describe("fragile cake movement penalty", () => {
  it("tops out slower while carrying a cake than a standard box", () => {
    const cfg = baseConfig();
    let box = carryingWorld("standard-box", 200, cfg);
    let cake = carryingWorld("fragile-cake", 200, cfg);
    for (let i = 0; i < 120; i += 1) {
      box = stepGameWorld(box, withBlue({ right: true }), cfg, DT);
      cake = stepGameWorld(cake, withBlue({ right: true }), cfg, DT);
    }
    expect(cake.couriers.blue.velocityX).toBeGreaterThan(0);
    expect(cake.couriers.blue.velocityX).toBeLessThan(box.couriers.blue.velocityX);
  });
});
