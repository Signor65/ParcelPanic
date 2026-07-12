import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadLevelFromFile } from "@parcel-panic/levels/loader";
import {
  FIXED_DT_SECONDS,
  TICKS_PER_SECOND,
  createInitialWorldState,
  stepGameWorld,
  type GameWorldConfig,
} from "@parcel-panic/simulation";
import type { TeamInputState, TeamRecord } from "@parcel-panic/protocol";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LEVEL_PATH = path.join(ROOT_DIR, "levels", "main-street.json");
const SIMULATED_SECONDS = 5;

const idleInput: TeamInputState = {
  left: false,
  right: false,
  jumpPressedThisTick: false,
  actionPressedThisTick: false,
  actionReleasedThisTick: false,
  actionHeldDurationMs: 0,
};

const idleInputs: TeamRecord<TeamInputState> = { blue: idleInput, red: idleInput };

async function main(): Promise<void> {
  const level = await loadLevelFromFile(LEVEL_PATH);

  const config: GameWorldConfig = {
    staticRects: level.staticRects,
    deliveryZones: level.deliveryZones,
    depotPosition: level.depotPosition,
    trafficLanes: level.trafficLanes,
    safePavementMarkers: level.safePavementMarkers,
    randomSeed: level.randomSeed,
  };

  let world = createInitialWorldState(config, level.spawnPoints);
  const totalTicks = Math.round(SIMULATED_SECONDS * TICKS_PER_SECOND);

  for (let tick = 0; tick < totalTicks; tick += 1) {
    world = stepGameWorld(world, idleInputs, config, FIXED_DT_SECONDS);
  }

  console.log(`Simulated ${totalTicks} ticks (${SIMULATED_SECONDS}s) of level "${level.id}"`);
  console.log(
    `Blue courier: x=${world.couriers.blue.x.toFixed(2)} y=${world.couriers.blue.y.toFixed(2)}`,
  );
  console.log(
    `Red courier:  x=${world.couriers.red.x.toFixed(2)} y=${world.couriers.red.y.toFixed(2)}`,
  );
  console.log(`Deliveries: blue=${world.deliveries.blue} red=${world.deliveries.red}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
