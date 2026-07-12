import type Phaser from "phaser";
import {
  TICKS_PER_SECOND,
  type CrossingDefinition,
  type CrossingState,
} from "@parcel-panic/simulation";

const SIGNAL_COLORS = {
  idle: 0x51cf66, // green: traffic flows
  clearing: 0xffd23f, // amber: clearing
  walk: 0xe25555, // red: traffic stopped, safe to cross
  warning: 0xff922b, // orange: about to resume
} as const;

const ZONE_COLOR = 0xffffff;
const BUTTON_COLOR = 0xffd23f;

// Renders the crossing zone, a traffic signal coloured by phase, the button, and a
// per-second countdown during the walk and warning phases. Pure rendering from world state.
export class CrossingView {
  private readonly zone: Phaser.GameObjects.Rectangle;
  private readonly signal: Phaser.GameObjects.Arc;
  private readonly button: Phaser.GameObjects.Rectangle;
  private readonly countdown: Phaser.GameObjects.Text;

  constructor(
    scene: Phaser.Scene,
    private readonly definition: CrossingDefinition,
  ) {
    const { zone, button } = definition;
    this.zone = scene.add
      .rectangle(zone.x, zone.y, zone.width, zone.height, ZONE_COLOR, 0.12)
      .setOrigin(0, 0);
    this.button = scene.add.rectangle(button.x, button.y, 10, 10, BUTTON_COLOR).setOrigin(0.5, 0.5);
    this.signal = scene.add.circle(zone.x + zone.width / 2, zone.y - 18, 8, SIGNAL_COLORS.idle);
    this.countdown = scene.add
      .text(zone.x + zone.width / 2, zone.y - 40, "", {
        fontFamily: "monospace",
        fontSize: "18px",
        color: "#ffffff",
      })
      .setOrigin(0.5, 0.5);
  }

  render(state: CrossingState, tick: number): void {
    const color = SIGNAL_COLORS[state.phase];
    this.signal.setFillStyle(color);
    this.zone.setFillStyle(color, state.phase === "idle" ? 0.08 : 0.2);

    if (state.phase === "walk" || state.phase === "warning") {
      const secondsLeft = Math.max(0, Math.ceil((state.phaseEndsAtTick - tick) / TICKS_PER_SECOND));
      this.countdown.setText(String(secondsLeft)).setVisible(true);
    } else {
      this.countdown.setVisible(false);
    }
  }
}
