import { describe, expect, it } from "vitest";
import type { TeamInputState, TeamRecord } from "@parcel-panic/protocol";
import {
  createInitialWorldState,
  stepGameWorld,
  type DeliveryZone,
  type GameWorldConfig,
  type GameWorldState,
} from "../GameSimulation.js";
import { createPackageBody, placePackageOnGround } from "../PackageSimulation.js";
import type { PackageBody } from "../PackageSimulation.js";
import type { Rect } from "../collision/aabb.js";

const FLOOR: Rect = { x: 0, y: 480, width: 960, height: 60 };
const BLUE_ZONE: DeliveryZone = {
  teamId: "blue",
  rect: { x: 10, y: 420, width: 90, height: 60 },
};
const RED_ZONE: DeliveryZone = {
  teamId: "red",
  rect: { x: 860, y: 420, width: 90, height: 60 },
};

function config(): GameWorldConfig {
  return {
    staticRects: [FLOOR],
    deliveryZones: [BLUE_ZONE, RED_ZONE],
    depotPosition: { x: 460, y: 420 },
  };
}

function idleInputs(
  overrides: Partial<TeamRecord<Partial<TeamInputState>>> = {},
): TeamRecord<TeamInputState> {
  const base: TeamInputState = {
    left: false,
    right: false,
    jumpPressedThisTick: false,
    actionPressedThisTick: false,
    actionReleasedThisTick: false,
    actionHeldDurationMs: 0,
  };
  return {
    blue: { ...base, ...overrides.blue },
    red: { ...base, ...overrides.red },
  };
}

describe("stepGameWorld package lifecycle", () => {
  it("lets the blue courier pick up the package at the depot", () => {
    const cfg = config();
    const world = createInitialWorldState(cfg, {
      blue: cfg.depotPosition,
      red: { x: 820, y: 420 },
    });

    const next = stepGameWorld(
      world,
      idleInputs({ blue: { actionPressedThisTick: true } }),
      cfg,
      1 / 60,
    );

    expect(next.couriers.blue.carriedPackageId).toBe("package-1");
    expect(next.packages[0]?.lifecycleState).toBe("carried");
    expect(next.packages[0]?.carriedByTeamId).toBe("blue");
  });

  it("places a carried package gently on a second action press outside a delivery zone", () => {
    const cfg = config();
    let world = createInitialWorldState(cfg, {
      blue: cfg.depotPosition,
      red: { x: 820, y: 420 },
    });
    world = stepGameWorld(
      world,
      idleInputs({ blue: { actionPressedThisTick: true } }),
      cfg,
      1 / 60,
    );

    const placed = stepGameWorld(
      world,
      idleInputs({ blue: { actionPressedThisTick: true } }),
      cfg,
      1 / 60,
    );

    expect(placed.couriers.blue.carriedPackageId).toBeNull();
    expect(placed.packages[0]?.lifecycleState).toBe("grounded");
    expect(placed.packages[0]?.carriedByTeamId).toBeNull();
  });

  it("delivers the package and increments the team score when standing in the delivery zone", () => {
    const cfg = config();
    const world = createInitialWorldState(cfg, {
      blue: { x: 30, y: 480 - 64 },
      red: { x: 820, y: 420 },
    });
    const carrying = {
      ...world,
      couriers: {
        ...world.couriers,
        blue: { ...world.couriers.blue, carriedPackageId: "package-1" },
      },
      packages: [
        {
          ...world.packages[0]!,
          lifecycleState: "carried" as const,
          carriedByTeamId: "blue" as const,
        },
      ],
    };

    const delivered = stepGameWorld(
      carrying,
      idleInputs({ blue: { actionPressedThisTick: true } }),
      cfg,
      1 / 60,
    );

    expect(delivered.deliveries.blue).toBe(1);
    expect(delivered.couriers.blue.carriedPackageId).toBeNull();
    expect(delivered.packages[0]?.lifecycleState).toBe("atDepot");
    expect(delivered.packages[0]?.x).toBe(cfg.depotPosition.x);
    expect(delivered.packages[0]?.y).toBe(cfg.depotPosition.y);
  });
});

describe("stepGameWorld pickup targeting priority", () => {
  // Blue courier grounded at x=100 -> centre x=120, top y=416 (480 floor - 64 height).
  function worldWithGroundedPackages(packages: readonly PackageBody[]): GameWorldState {
    const cfg = config();
    const base = createInitialWorldState(cfg, {
      blue: { x: 100, y: 480 - 64 },
      red: { x: 820, y: 420 },
    });
    return { ...base, packages };
  }

  function blueAction(world: GameWorldState): GameWorldState {
    return stepGameWorld(
      world,
      idleInputs({ blue: { actionPressedThisTick: true } }),
      config(),
      1 / 60,
    );
  }

  it("picks up the nearest in-range package when several are candidates", () => {
    // near: dx=20 from centre; far: dx=40. Both level with the courier (dy=0) and in range.
    const near = placePackageOnGround(createPackageBody("package-near", 0, 0), 140, 416);
    const far = placePackageOnGround(createPackageBody("package-far", 0, 0), 160, 416);
    const next = blueAction(worldWithGroundedPackages([far, near]));

    expect(next.couriers.blue.carriedPackageId).toBe("package-near");
    expect(next.packages.find((p) => p.id === "package-near")?.lifecycleState).toBe("carried");
    expect(next.packages.find((p) => p.id === "package-far")?.lifecycleState).toBe("grounded");
  });

  it("breaks equal-distance ties deterministically by the lower stable id", () => {
    // Both packages are exactly 20px from the courier centre (one left, one right).
    const left = placePackageOnGround(createPackageBody("package-b", 0, 0), 100, 416);
    const right = placePackageOnGround(createPackageBody("package-a", 0, 0), 140, 416);
    const next = blueAction(worldWithGroundedPackages([left, right]));

    expect(next.couriers.blue.carriedPackageId).toBe("package-a");
  });

  it("picks up nothing when the only package is out of range", () => {
    const outOfRange = placePackageOnGround(createPackageBody("package-far", 0, 0), 320, 416);
    const next = blueAction(worldWithGroundedPackages([outOfRange]));

    expect(next.couriers.blue.carriedPackageId).toBeNull();
    expect(next.packages[0]?.lifecycleState).toBe("grounded");
  });

  it("ignores delivered packages as pickup candidates", () => {
    const delivered: PackageBody = {
      ...placePackageOnGround(createPackageBody("package-done", 0, 0), 130, 416),
      lifecycleState: "delivered",
    };
    const next = blueAction(worldWithGroundedPackages([delivered]));

    expect(next.couriers.blue.carriedPackageId).toBeNull();
  });
});

describe("stepGameWorld determinism", () => {
  // A fixed, tick-indexed input timeline. Index i drives tick i for each team.
  const BLUE_TIMELINE: readonly Partial<TeamInputState>[] = [
    { actionPressedThisTick: true }, // grab package at depot
    { right: true },
    { right: true },
    { right: true, jumpPressedThisTick: true },
    { right: true },
    { left: true, right: true }, // brake
    { actionPressedThisTick: true }, // place it down
    {},
  ];
  const RED_TIMELINE: readonly Partial<TeamInputState>[] = [
    { left: true },
    { left: true, jumpPressedThisTick: true },
    { left: true },
    {},
    { right: true },
    { right: true },
    {},
    {},
  ];

  function replay(): GameWorldState {
    const cfg = config();
    let world = createInitialWorldState(cfg, {
      blue: cfg.depotPosition,
      red: { x: 820, y: 480 - 64 },
    });
    for (let i = 0; i < BLUE_TIMELINE.length; i += 1) {
      world = stepGameWorld(
        world,
        idleInputs({ blue: BLUE_TIMELINE[i] ?? {}, red: RED_TIMELINE[i] ?? {} }),
        cfg,
        1 / 60,
      );
    }
    return world;
  }

  function hashState(world: GameWorldState): string {
    // Order-stable, allocation-free-enough serialization of everything gameplay-visible.
    const couriers = (["blue", "red"] as const).map((t) => {
      const c = world.couriers[t];
      return `${t}:${c.x.toFixed(4)},${c.y.toFixed(4)},${c.velocityX.toFixed(4)},${c.velocityY.toFixed(4)},${c.facing},${c.grounded},${c.carriedPackageId}`;
    });
    const packages = world.packages
      .map(
        (p) =>
          `${p.id}:${p.lifecycleState},${p.x.toFixed(4)},${p.y.toFixed(4)},${p.carriedByTeamId}`,
      )
      .sort();
    return `t${world.tick}|${couriers.join("|")}|${packages.join("|")}|d${world.deliveries.blue},${world.deliveries.red}`;
  }

  it("produces an identical final state hash across independent replays of the same inputs", () => {
    expect(hashState(replay())).toBe(hashState(replay()));
  });

  it("is not vacuous: the replayed timeline actually moves the world", () => {
    const world = replay();
    // Blue picked up then placed the package; it must have left the depot origin.
    expect(world.tick).toBe(BLUE_TIMELINE.length);
    expect(world.packages[0]?.x).not.toBe(config().depotPosition.x);
  });
});
