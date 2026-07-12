import type Phaser from "phaser";
import type { LevelDefinition } from "@parcel-panic/levels";

const STATIC_RECT_COLOR = 0x3a3f4b;
const DEPOT_COLOR = 0xffd166;
const BLUE_ZONE_COLOR = 0x1f4e79;
const RED_ZONE_COLOR = 0x7a1f1f;
const ROAD_COLOR = 0x22252e;
const SAFE_MARKER_COLOR = 0x51cf66;
const PROTECTED_ZONE_COLOR = 0x9b8cff;
const ROAD_STRIP_HEIGHT = 8;

export function renderLevel(scene: Phaser.Scene, level: LevelDefinition): void {
  for (const rect of level.staticRects) {
    scene.add.rectangle(rect.x, rect.y, rect.width, rect.height, STATIC_RECT_COLOR).setOrigin(0, 0);
  }

  // A thin strip along each lane's ground line marks where vehicles travel.
  for (const lane of level.trafficLanes) {
    const xs = lane.path.map((point) => point.x);
    const ys = lane.path.map((point) => point.y);
    const left = Math.min(...xs);
    const width = Math.max(...xs) - left;
    const y = Math.min(...ys);
    scene.add
      .rectangle(left, y - ROAD_STRIP_HEIGHT, width, ROAD_STRIP_HEIGHT, ROAD_COLOR)
      .setOrigin(0, 0);
  }

  for (const marker of level.safePavementMarkers) {
    scene.add.rectangle(marker.x, marker.y, 6, 6, SAFE_MARKER_COLOR).setOrigin(0.5, 1);
  }

  // Protected zones: a package placed here is briefly safe from theft by the other team.
  for (const zone of level.protectedZones) {
    scene.add
      .rectangle(zone.x, zone.y, zone.width, zone.height, PROTECTED_ZONE_COLOR, 0.18)
      .setOrigin(0, 0);
  }

  for (const zone of level.deliveryZones) {
    const color = zone.teamId === "blue" ? BLUE_ZONE_COLOR : RED_ZONE_COLOR;
    scene.add
      .rectangle(zone.rect.x, zone.rect.y, zone.rect.width, zone.rect.height, color, 0.5)
      .setOrigin(0, 0);
  }

  scene.add.circle(level.depotPosition.x, level.depotPosition.y, 10, DEPOT_COLOR);
}
