import type Phaser from "phaser";
import type { LevelDefinition } from "@parcel-panic/levels";

const STATIC_RECT_COLOR = 0x3a3f4b;
const DEPOT_COLOR = 0xffd166;
const BLUE_ZONE_COLOR = 0x1f4e79;
const RED_ZONE_COLOR = 0x7a1f1f;

export function renderLevel(scene: Phaser.Scene, level: LevelDefinition): void {
  for (const rect of level.staticRects) {
    scene.add.rectangle(rect.x, rect.y, rect.width, rect.height, STATIC_RECT_COLOR).setOrigin(0, 0);
  }

  for (const zone of level.deliveryZones) {
    const color = zone.teamId === "blue" ? BLUE_ZONE_COLOR : RED_ZONE_COLOR;
    scene.add
      .rectangle(zone.rect.x, zone.rect.y, zone.rect.width, zone.rect.height, color, 0.5)
      .setOrigin(0, 0);
  }

  scene.add.circle(level.depotPosition.x, level.depotPosition.y, 10, DEPOT_COLOR);
}
