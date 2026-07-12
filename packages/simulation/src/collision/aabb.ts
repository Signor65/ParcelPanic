export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export function rectsIntersect(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export interface AxisResolution {
  readonly position: number;
  readonly displacement: number;
  readonly collided: boolean;
}

export function resolveHorizontalAxis(
  rect: Rect,
  displacementX: number,
  staticRects: readonly Rect[],
): AxisResolution {
  let x = rect.x + displacementX;
  let collided = false;
  const moving: Rect = { ...rect, x };
  for (const solid of staticRects) {
    if (!rectsIntersect(moving, solid)) continue;
    collided = true;
    if (displacementX > 0) {
      x = solid.x - rect.width;
    } else if (displacementX < 0) {
      x = solid.x + solid.width;
    }
  }
  return { position: x, displacement: collided ? 0 : displacementX, collided };
}

export function resolveVerticalAxis(
  rect: Rect,
  displacementY: number,
  staticRects: readonly Rect[],
): AxisResolution & { grounded: boolean } {
  let y = rect.y + displacementY;
  let collided = false;
  let grounded = false;
  const moving: Rect = { ...rect, y };
  for (const solid of staticRects) {
    if (!rectsIntersect(moving, solid)) continue;
    collided = true;
    if (displacementY > 0) {
      y = solid.y - rect.height;
      grounded = true;
    } else if (displacementY < 0) {
      y = solid.y + solid.height;
    }
  }
  return { position: y, displacement: collided ? 0 : displacementY, collided, grounded };
}
