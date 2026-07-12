// Data-driven package definitions (GAME_DESIGN.md §6). A package type is expressed by its
// numbers wherever possible; only add code when a genuinely new behaviour is required.
export interface PackageDefinition {
  readonly id: string;
  readonly displayName: string;
  readonly size: "small" | "medium" | "large";
  readonly weight: number;
  readonly baseDeliveryValue: number;
  // Higher fragility takes more condition damage per unit of impact speed.
  readonly fragility: number;
  readonly movementSpeedMultiplier: number;
  readonly jumpMultiplier: number;
  readonly canBeThrown: boolean;
  // Maximum condition bonus awarded for a pristine delivery (scaled by the condition grade).
  readonly conditionBonus: number;
}

export const PACKAGE_DEFINITIONS: Readonly<Record<string, PackageDefinition>> = {
  "standard-box": {
    id: "standard-box",
    displayName: "Standard Box",
    size: "medium",
    weight: 1,
    baseDeliveryValue: 10,
    fragility: 0.5,
    movementSpeedMultiplier: 1,
    jumpMultiplier: 1,
    canBeThrown: true,
    conditionBonus: 10,
  },
  "fragile-cake": {
    id: "fragile-cake",
    displayName: "Fragile Cake",
    size: "medium",
    weight: 1,
    baseDeliveryValue: 20,
    fragility: 2,
    movementSpeedMultiplier: 0.75,
    jumpMultiplier: 0.9,
    canBeThrown: true,
    conditionBonus: 50,
  },
};

export const DEFAULT_PACKAGE_DEFINITION_ID = "standard-box";

export function getPackageDefinition(id: string): PackageDefinition {
  const definition = PACKAGE_DEFINITIONS[id];
  if (definition === undefined) {
    throw new Error(`Unknown package definition: ${id}`);
  }
  return definition;
}

export function packageSizePx(size: PackageDefinition["size"]): number {
  switch (size) {
    case "small":
      return 16;
    case "medium":
      return 22;
    case "large":
      return 30;
    default: {
      const exhaustive: never = size;
      return exhaustive;
    }
  }
}
