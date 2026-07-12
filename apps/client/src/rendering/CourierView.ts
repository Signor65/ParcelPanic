import type Phaser from "phaser";
import type { CourierBody } from "@parcel-panic/simulation";

export class CourierView {
  private readonly rectangle: Phaser.GameObjects.Rectangle;
  private readonly facingIndicator: Phaser.GameObjects.Triangle;

  constructor(scene: Phaser.Scene, color: number) {
    this.rectangle = scene.add.rectangle(0, 0, 1, 1, color).setOrigin(0, 0);
    this.facingIndicator = scene.add.triangle(0, 0, 0, 6, 12, 0, 0, -6, 0xffffff).setOrigin(0, 0);
  }

  render(body: CourierBody): void {
    this.rectangle.setPosition(body.x, body.y);
    this.rectangle.setSize(body.width, body.height);

    const centerX = body.x + body.width / 2;
    const centerY = body.y + body.height / 2;
    this.facingIndicator.setPosition(centerX, centerY);
    this.facingIndicator.setScale(body.facing, 1);
  }
}
