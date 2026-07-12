import type Phaser from "phaser";
import type { PackageBody } from "@parcel-panic/simulation";

export class PackageView {
  private readonly rectangle: Phaser.GameObjects.Rectangle;

  constructor(scene: Phaser.Scene, color: number) {
    this.rectangle = scene.add.rectangle(0, 0, 1, 1, color).setOrigin(0, 0);
  }

  render(body: PackageBody): void {
    this.rectangle.setPosition(body.x - body.width / 2, body.y - body.height);
    this.rectangle.setSize(body.width, body.height);
    this.rectangle.setVisible(body.lifecycleState !== "delivered");
  }
}
