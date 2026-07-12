import type Phaser from "phaser";
import type { PackageBody } from "@parcel-panic/simulation";

// Blend the base colour toward a dark, cracked red as condition falls, so damage reads at a
// glance. A destroyed package is hidden until it respawns.
const DAMAGED_COLOR = { r: 0x6a, g: 0x2a, b: 0x2a };

function tintForCondition(base: number, condition: number): number {
  const t = 1 - Math.max(0, Math.min(100, condition)) / 100;
  const br = (base >> 16) & 0xff;
  const bg = (base >> 8) & 0xff;
  const bb = base & 0xff;
  const r = Math.round(br + (DAMAGED_COLOR.r - br) * t);
  const g = Math.round(bg + (DAMAGED_COLOR.g - bg) * t);
  const b = Math.round(bb + (DAMAGED_COLOR.b - bb) * t);
  return (r << 16) | (g << 8) | b;
}

export class PackageView {
  private readonly rectangle: Phaser.GameObjects.Rectangle;
  private readonly conditionLabel: Phaser.GameObjects.Text;

  constructor(
    scene: Phaser.Scene,
    private readonly baseColor: number,
  ) {
    this.rectangle = scene.add.rectangle(0, 0, 1, 1, baseColor).setOrigin(0, 0);
    this.conditionLabel = scene.add
      .text(0, 0, "", { fontFamily: "monospace", fontSize: "11px", color: "#ffffff" })
      .setOrigin(0.5, 1);
  }

  render(body: PackageBody): void {
    const visible = body.lifecycleState !== "delivered" && body.lifecycleState !== "destroyed";
    this.rectangle.setVisible(visible);
    this.conditionLabel.setVisible(visible);
    if (!visible) return;

    this.rectangle.setPosition(body.x - body.width / 2, body.y - body.height);
    this.rectangle.setSize(body.width, body.height);
    this.rectangle.setFillStyle(tintForCondition(this.baseColor, body.condition));

    this.conditionLabel.setPosition(body.x, body.y - body.height - 3);
    this.conditionLabel.setText(String(Math.round(body.condition)));
  }
}
