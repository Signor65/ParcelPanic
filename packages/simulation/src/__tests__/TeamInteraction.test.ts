import { describe, expect, it } from "vitest";
import type { TeamId, TeamInputState, TeamRecord } from "@parcel-panic/protocol";
import {
  createInitialWorldState,
  stepGameWorld,
  type GameWorldConfig,
  type GameWorldState,
} from "../GameSimulation.js";
import { placePackageOnGround } from "../PackageSimulation.js";
import {
  PACKAGE_PROTECTION_TICKS,
  SHOVE_COOLDOWN_TICKS,
  SHOVE_IMMUNITY_TICKS,
} from "../constants.js";

const DT = 1 / 60;
const FLOOR_Y = 480;
const PROTECTED_ZONE = { x: 80, y: 420, width: 90, height: 70 };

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

function press(team: TeamId): TeamRecord<TeamInputState> {
  const inputs = idle();
  return { ...inputs, [team]: { ...inputs[team], actionPressedThisTick: true } };
}

function release(team: TeamId, heldMs: number): TeamRecord<TeamInputState> {
  const inputs = idle();
  return {
    ...inputs,
    [team]: { ...inputs[team], actionReleasedThisTick: true, actionHeldDurationMs: heldMs },
  };
}

function baseConfig(withProtectedZone = false): GameWorldConfig {
  return {
    staticRects: [{ x: 0, y: FLOOR_Y, width: 960, height: 60 }],
    deliveryZones: [
      { teamId: "blue", rect: { x: 700, y: 420, width: 90, height: 60 } },
      { teamId: "red", rect: { x: 860, y: 420, width: 90, height: 60 } },
    ],
    depotPosition: { x: 250, y: 420 }, // away from the shove/theft test positions
    trafficLanes: [],
    safePavementMarkers: [],
    randomSeed: 0,
    ...(withProtectedZone ? { protectedZones: [PROTECTED_ZONE] } : {}),
  };
}

// Two grounded, empty-handed couriers at the given x positions.
function twoCourierWorld(cfg: GameWorldConfig, blueX: number, redX: number): GameWorldState {
  const base = createInitialWorldState(cfg, {
    blue: { x: blueX, y: FLOOR_Y - 64 },
    red: { x: redX, y: FLOOR_Y - 64 },
  });
  return {
    ...base,
    couriers: {
      blue: { ...base.couriers.blue, grounded: true },
      red: { ...base.couriers.red, grounded: true },
    },
  };
}

describe("package theft", () => {
  it("lets either team pick up a grounded neutral package, keeping its condition", () => {
    const cfg = baseConfig();
    let world = twoCourierWorld(cfg, 100, 130);
    // A grounded, unprotected package near the red courier, already partially damaged.
    world = {
      ...world,
      packages: [{ ...placePackageOnGround(world.packages[0]!, 150, FLOOR_Y), condition: 60 }],
    };

    const next = stepGameWorld(world, press("red"), cfg, DT);
    expect(next.couriers.red.carriedPackageId).toBe("package-1");
    expect(next.packages[0]!.carriedByTeamId).toBe("red");
    expect(next.packages[0]!.condition).toBe(60); // keeps its damage history on theft
  });
});

describe("protected zones", () => {
  it("protects a placed package from the other team until protection expires", () => {
    const cfg = baseConfig(true);
    let world = twoCourierWorld(cfg, 100, 135); // blue inside the protected zone, red beside it
    world = {
      ...world,
      couriers: {
        ...world.couriers,
        blue: { ...world.couriers.blue, carriedPackageId: "package-1" },
      },
      packages: [{ ...world.packages[0]!, lifecycleState: "carried", carriedByTeamId: "blue" }],
    };

    // Blue gently places the package inside the protected zone.
    world = stepGameWorld(world, release("blue", 100), cfg, DT);
    const placed = world.packages[0]!;
    expect(placed.lifecycleState).toBe("grounded");
    expect(placed.protectedForTeamId).toBe("blue");
    expect(placed.protectedUntilTick).toBeGreaterThan(world.tick);

    // Red cannot steal it while protected.
    const redBlocked = stepGameWorld(world, press("red"), cfg, DT);
    expect(redBlocked.couriers.red.carriedPackageId).toBeNull();

    // After protection expires, red can take it.
    let current = world;
    while (current.tick < placed.protectedUntilTick) {
      current = stepGameWorld(current, idle(), cfg, DT);
    }
    const redTakes = stepGameWorld(current, press("red"), cfg, DT);
    expect(redTakes.couriers.red.carriedPackageId).toBe("package-1");
    expect(PACKAGE_PROTECTION_TICKS).toBeGreaterThan(0);
  });
});

describe("shove", () => {
  it("only shoves the opposing courier within range, in the facing direction", () => {
    const cfg = baseConfig();
    const outOfRange = stepGameWorld(twoCourierWorld(cfg, 400, 520), press("blue"), cfg, DT);
    expect(outOfRange.couriers.red.velocityX).toBe(0);

    const inRange = stepGameWorld(twoCourierWorld(cfg, 400, 430), press("blue"), cfg, DT);
    expect(inRange.couriers.red.velocityX).toBeGreaterThan(0); // blue is left of red -> pushed right
    expect(inRange.couriers.red.velocityY).toBeLessThan(0); // small upward pop
  });

  it("puts the shover on cooldown and rejects an immediate second shove", () => {
    const cfg = baseConfig();
    const world = twoCourierWorld(cfg, 400, 430);
    const after = stepGameWorld(world, press("blue"), cfg, DT);
    expect(after.couriers.blue.shoveCooldownUntilTick).toBe(world.tick + SHOVE_COOLDOWN_TICKS);

    // Pressing again while on cooldown does not start a new shove (cooldown unchanged).
    const second = stepGameWorld(after, press("blue"), cfg, DT);
    expect(second.couriers.blue.shoveCooldownUntilTick).toBe(
      after.couriers.blue.shoveCooldownUntilTick,
    );
  });

  it("scales the shove impulse with the shover's movement speed", () => {
    const cfg = baseConfig();
    const slow = stepGameWorld(twoCourierWorld(cfg, 400, 430), press("blue"), cfg, DT);

    const fastWorld = twoCourierWorld(cfg, 400, 430);
    const fast = stepGameWorld(
      {
        ...fastWorld,
        couriers: { ...fastWorld.couriers, blue: { ...fastWorld.couriers.blue, velocityX: 260 } },
      },
      press("blue"),
      cfg,
      DT,
    );
    expect(fast.couriers.red.velocityX).toBeGreaterThan(slow.couriers.red.velocityX);
  });

  it("only knocks a carried package loose when the shove is fast enough", () => {
    const cfg = baseConfig();
    const carrying = (): GameWorldState => {
      const world = twoCourierWorld(cfg, 400, 430);
      return {
        ...world,
        couriers: {
          ...world.couriers,
          red: { ...world.couriers.red, carriedPackageId: "package-1" },
        },
        packages: [{ ...world.packages[0]!, lifecycleState: "carried", carriedByTeamId: "red" }],
      };
    };

    const slow = stepGameWorld(carrying(), press("blue"), cfg, DT);
    expect(slow.couriers.red.carriedPackageId).toBe("package-1"); // stationary shover -> kept

    const fastWorld = carrying();
    const fast = stepGameWorld(
      {
        ...fastWorld,
        couriers: { ...fastWorld.couriers, blue: { ...fastWorld.couriers.blue, velocityX: 260 } },
      },
      press("blue"),
      cfg,
      DT,
    );
    expect(fast.couriers.red.carriedPackageId).toBeNull(); // fast shover -> dropped
    expect(fast.packages[0]!.lifecycleState).toBe("grounded");
  });

  it("cannot re-shove a courier that is still recovering (anti-stun-lock)", () => {
    const cfg = baseConfig();
    const world = twoCourierWorld(cfg, 400, 430);
    const first = stepGameWorld(world, press("blue"), cfg, DT);
    expect(first.couriers.red.shoveImmuneUntilTick).toBe(world.tick + SHOVE_IMMUNITY_TICKS);

    // Clear the shover's cooldown so only the target's immunity can block the next shove.
    const readyBlue: GameWorldState = {
      ...first,
      couriers: { ...first.couriers, blue: { ...first.couriers.blue, shoveCooldownUntilTick: 0 } },
    };
    const second = stepGameWorld(readyBlue, press("blue"), cfg, DT);
    // Still immune -> no fresh shove, so the immunity window is not extended.
    expect(second.couriers.red.shoveImmuneUntilTick).toBe(first.couriers.red.shoveImmuneUntilTick);
  });
});
