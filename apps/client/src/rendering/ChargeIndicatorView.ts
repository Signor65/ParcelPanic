import type Phaser from "phaser";
import type { CourierBody } from "@parcel-panic/simulation";
import { THROW_MAX_CHARGE_MS, THROW_MIN_CHARGE_MS } from "@parcel-panic/simulation";

const BAR_WIDTH_PX = 44;
const BAR_HEIGHT_PX = 6;
const BAR_OFFSET_Y_PX = 16;
const PLACE_COLOR = 0x9aa0a6;
const THROW_COLOR = 0x51cf66;

// Purely local, immediate visual feedback while a carried package is being charged.
// It reads the local input hold time and simulation thresholds; it holds no gameplay
// rules and never feeds back into the simulation.
export class ChargeIndicatorView {
  private readonly background: Phaser.GameObjects.Rectangle;
  private readonly fill: Phaser.GameObjects.Rectangle;
  private readonly thresholdMark: Phaser.GameObjects.Rectangle;

  constructor(scene: Phaser.Scene) {
    this.background = scene.add
      .rectangle(0, 0, BAR_WIDTH_PX, BAR_HEIGHT_PX, 0x000000, 0.5)
      .setOrigin(0, 0.5)
      .setVisible(false);
    this.fill = scene.add
      .rectangle(0, 0, 1, BAR_HEIGHT_PX, PLACE_COLOR)
      .setOrigin(0, 0.5)
      .setVisible(false);
    this.thresholdMark = scene.add
      .rectangle(0, 0, 2, BAR_HEIGHT_PX + 4, 0xffffff)
      .setOrigin(0.5, 0.5)
      .setVisible(false);
  }

  render(courier: CourierBody, carrying: boolean, actionHeldMs: number): void {
    const active = carrying && actionHeldMs > 0;
    this.background.setVisible(active);
    this.fill.setVisible(active);
    this.thresholdMark.setVisible(active);
    if (!active) return;

    const left = courier.x + courier.width / 2 - BAR_WIDTH_PX / 2;
    const y = courier.y - BAR_OFFSET_Y_PX;
    const chargeFraction = Math.min(actionHeldMs, THROW_MAX_CHARGE_MS) / THROW_MAX_CHARGE_MS;

    this.background.setPosition(left, y);
    this.fill.setPosition(left, y);
    this.fill.setSize(Math.max(1, BAR_WIDTH_PX * chargeFraction), BAR_HEIGHT_PX);
    this.fill.setFillStyle(actionHeldMs >= THROW_MIN_CHARGE_MS ? THROW_COLOR : PLACE_COLOR);
    this.thresholdMark.setPosition(
      left + (BAR_WIDTH_PX * THROW_MIN_CHARGE_MS) / THROW_MAX_CHARGE_MS,
      y,
    );
  }
}
