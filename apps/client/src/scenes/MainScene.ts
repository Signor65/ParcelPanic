import Phaser from "phaser";
import { validateLevelDefinition } from "@parcel-panic/levels";
import type { TeamInputState, TeamRecord } from "@parcel-panic/protocol";
import {
  FIXED_DT_MS,
  FIXED_DT_SECONDS,
  MAX_CATCH_UP_STEPS,
  createInitialWorldState,
  stepGameWorld,
  type GameWorldConfig,
  type GameWorldState,
} from "@parcel-panic/simulation";
import mainStreetLevelData from "../../../../levels/main-street.json";
import { InputAggregator } from "../input/InputAggregator.js";
import { CourierView } from "../rendering/CourierView.js";
import { PackageView } from "../rendering/PackageView.js";
import { ChargeIndicatorView } from "../rendering/ChargeIndicatorView.js";
import { TrafficView } from "../rendering/TrafficView.js";
import { CrossingView } from "../rendering/CrossingView.js";
import { renderLevel } from "../rendering/LevelView.js";
import { ScoreboardView } from "../ui/ScoreboardView.js";

const BLUE_COLOR = 0x4da6ff;
const RED_COLOR = 0xff6b6b;
const PACKAGE_COLOR = 0xd9b382;

export class MainScene extends Phaser.Scene {
  private inputAggregator!: InputAggregator;
  private config!: GameWorldConfig;
  private world!: GameWorldState;
  private courierViews!: TeamRecord<CourierView>;
  private chargeIndicators!: TeamRecord<ChargeIndicatorView>;
  private packageView!: PackageView;
  private trafficView!: TrafficView;
  private crossingView: CrossingView | null = null;
  private scoreboard!: ScoreboardView;
  private latestInputs!: TeamRecord<TeamInputState>;
  private lastTimeMs = 0;
  private accumulatorMs = 0;

  constructor() {
    super("main");
  }

  create(): void {
    const level = validateLevelDefinition(mainStreetLevelData);

    this.config = {
      staticRects: level.staticRects,
      deliveryZones: level.deliveryZones,
      depotPosition: level.depotPosition,
      trafficLanes: level.trafficLanes,
      safePavementMarkers: level.safePavementMarkers,
      protectedZones: level.protectedZones,
      randomSeed: level.randomSeed,
      ...(level.crossing === undefined ? {} : { crossing: level.crossing }),
    };
    this.world = createInitialWorldState(
      this.config,
      level.spawnPoints,
      "package-1",
      level.startingPackageDefinitionId,
    );

    renderLevel(this, level);

    this.courierViews = {
      blue: new CourierView(this, BLUE_COLOR),
      red: new CourierView(this, RED_COLOR),
    };
    this.chargeIndicators = {
      blue: new ChargeIndicatorView(this),
      red: new ChargeIndicatorView(this),
    };
    this.packageView = new PackageView(this, PACKAGE_COLOR);
    this.trafficView = new TrafficView(this);
    if (this.config.crossing !== undefined) {
      this.crossingView = new CrossingView(this, this.config.crossing);
    }
    this.scoreboard = new ScoreboardView(document);
    this.inputAggregator = new InputAggregator(window);
    this.latestInputs = this.inputAggregator.sample(0);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.inputAggregator.dispose();
    });

    this.renderWorld();
  }

  override update(time: number, deltaMs: number): void {
    this.lastTimeMs = time;
    this.accumulatorMs += deltaMs;
    const inputs = this.inputAggregator.sample(deltaMs);
    this.latestInputs = inputs;

    let steps = 0;
    while (this.accumulatorMs >= FIXED_DT_MS && steps < MAX_CATCH_UP_STEPS) {
      this.world = stepGameWorld(this.world, inputs, this.config, FIXED_DT_SECONDS);
      this.accumulatorMs -= FIXED_DT_MS;
      steps += 1;
    }

    this.renderWorld();
  }

  private renderWorld(): void {
    this.courierViews.blue.render(this.world.couriers.blue);
    this.courierViews.red.render(this.world.couriers.red);

    this.chargeIndicators.blue.render(
      this.world.couriers.blue,
      this.world.couriers.blue.carriedPackageId !== null,
      this.latestInputs.blue.actionHeldDurationMs,
    );
    this.chargeIndicators.red.render(
      this.world.couriers.red,
      this.world.couriers.red.carriedPackageId !== null,
      this.latestInputs.red.actionHeldDurationMs,
    );

    this.trafficView.render(this.world.traffic.vehicles, this.lastTimeMs);
    this.crossingView?.render(this.world.crossing, this.world.tick);

    const carriedPackage = this.world.packages[0];
    if (carriedPackage !== undefined) {
      this.packageView.render(carriedPackage);
    }

    this.scoreboard.render(this.world.deliveries);
  }
}
