import { describe, expect, it } from "vitest";
import type { TeamInputState, TeamRecord } from "@parcel-panic/protocol";
import {
  createInitialWorldState,
  stepGameWorld,
  type DeliveryZone,
  type GameWorldConfig,
} from "../GameSimulation.js";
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
