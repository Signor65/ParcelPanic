import type Phaser from "phaser";
import { VEHICLE_DEFINITIONS, type VehicleBody, type VehicleType } from "@parcel-panic/simulation";

const VEHICLE_COLORS: Readonly<Record<VehicleType, number>> = {
  car: 0xe25555,
  van: 0x5b8def,
  truck: 0x8a8f98,
};

// A fast vehicle still near its lane entry is "incoming" and gets a warning cue.
const WARNING_PROGRESS = 0.18;
const WARNING_COLOR = 0xffd23f;

// Renders vehicles as placeholder rectangles and shows a pulsing warning marker above
// fast vehicles that have just entered a lane. Pure rendering; reconciles Phaser objects
// to the current vehicle set each frame.
export class TrafficView {
  private readonly vehicleRects = new Map<string, Phaser.GameObjects.Rectangle>();
  private readonly warningMarks = new Map<string, Phaser.GameObjects.Triangle>();

  constructor(private readonly scene: Phaser.Scene) {}

  render(vehicles: readonly VehicleBody[], timeMs: number): void {
    const liveVehicleIds = new Set<string>();
    const activeWarningIds = new Set<string>();

    for (const vehicle of vehicles) {
      liveVehicleIds.add(vehicle.id);

      let rect = this.vehicleRects.get(vehicle.id);
      if (rect === undefined) {
        rect = this.scene.add
          .rectangle(0, 0, vehicle.width, vehicle.height, VEHICLE_COLORS[vehicle.type])
          .setOrigin(0, 0);
        this.vehicleRects.set(vehicle.id, rect);
      }
      rect.setPosition(vehicle.x, vehicle.y).setSize(vehicle.width, vehicle.height);

      if (VEHICLE_DEFINITIONS[vehicle.type].isFast && vehicle.pathProgress < WARNING_PROGRESS) {
        activeWarningIds.add(vehicle.id);
        let mark = this.warningMarks.get(vehicle.id);
        if (mark === undefined) {
          mark = this.scene.add.triangle(0, 0, 0, 0, 18, -26, 36, 0, WARNING_COLOR).setOrigin(0, 0);
          this.warningMarks.set(vehicle.id, mark);
        }
        const direction = Math.sign(vehicle.velocityX) || 1;
        mark.setPosition(vehicle.x + vehicle.width / 2 - 18, vehicle.y - 34);
        mark.setScale(direction, 1);
        mark.setAlpha(0.4 + 0.6 * Math.abs(Math.sin(timeMs / 120)));
      }
    }

    for (const [id, rect] of this.vehicleRects) {
      if (liveVehicleIds.has(id)) continue;
      rect.destroy();
      this.vehicleRects.delete(id);
    }
    for (const [id, mark] of this.warningMarks) {
      if (activeWarningIds.has(id)) continue;
      mark.destroy();
      this.warningMarks.delete(id);
    }
  }
}
