import { describe, expect, it } from "vitest";
import { LevelValidationError, validateLevelDefinition } from "../validation.js";

function validLevel(): unknown {
  return {
    id: "test-level",
    staticRects: [{ x: 0, y: 480, width: 960, height: 60 }],
    spawnPoints: {
      blue: { x: 80, y: 400 },
      red: { x: 820, y: 400 },
    },
    deliveryZones: [
      { teamId: "blue", rect: { x: 10, y: 420, width: 90, height: 60 } },
      { teamId: "red", rect: { x: 860, y: 420, width: 90, height: 60 } },
    ],
    depotPosition: { x: 460, y: 420 },
  };
}

describe("validateLevelDefinition", () => {
  it("accepts a well-formed level", () => {
    const level = validateLevelDefinition(validLevel());
    expect(level.id).toBe("test-level");
    expect(level.deliveryZones).toHaveLength(2);
  });

  it("rejects a level missing a team delivery zone", () => {
    const level = validLevel() as { deliveryZones: unknown[] };
    level.deliveryZones = [level.deliveryZones[0] as unknown];
    expect(() => validateLevelDefinition(level)).toThrow(LevelValidationError);
  });

  it("rejects a level with a non-numeric spawn point", () => {
    const level = validLevel() as { spawnPoints: { blue: unknown } };
    level.spawnPoints.blue = { x: "not-a-number", y: 400 };
    expect(() => validateLevelDefinition(level)).toThrow(LevelValidationError);
  });

  it("rejects a rect with non-positive dimensions", () => {
    const level = validLevel() as { staticRects: unknown[] };
    level.staticRects = [{ x: 0, y: 0, width: 0, height: 10 }];
    expect(() => validateLevelDefinition(level)).toThrow(LevelValidationError);
  });

  it("accepts and preserves an optional starting package definition id", () => {
    const level = validLevel() as Record<string, unknown>;
    level.startingPackageDefinitionId = "fragile-cake";
    expect(validateLevelDefinition(level).startingPackageDefinitionId).toBe("fragile-cake");
    // Omitted -> undefined (simulation applies its default).
    expect(validateLevelDefinition(validLevel()).startingPackageDefinitionId).toBeUndefined();
  });

  it("rejects an empty starting package definition id", () => {
    const level = validLevel() as Record<string, unknown>;
    level.startingPackageDefinitionId = "";
    expect(() => validateLevelDefinition(level)).toThrow(LevelValidationError);
  });
});
