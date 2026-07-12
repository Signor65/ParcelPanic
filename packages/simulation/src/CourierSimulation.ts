import type { TeamInputState } from "@parcel-panic/protocol";
import type { Rect } from "./collision/aabb.js";
import { resolveHorizontalAxis, resolveVerticalAxis } from "./collision/aabb.js";
import {
  BRAKE_DECELERATION_PX_PER_S2,
  COURIER_HEIGHT_PX,
  COURIER_WIDTH_PX,
  COYOTE_TIME_MS,
  FRICTION_DECELERATION_PX_PER_S2,
  GRAVITY_PX_PER_S2,
  JUMP_BUFFER_MS,
  JUMP_VELOCITY_PX_PER_S,
  MAX_FALL_SPEED_PX_PER_S,
  MAX_MOVE_SPEED_PX_PER_S,
  MOVE_ACCELERATION_PX_PER_S2,
} from "./constants.js";

export interface CourierBody {
  readonly x: number;
  readonly y: number;
  readonly velocityX: number;
  readonly velocityY: number;
  readonly width: number;
  readonly height: number;
  readonly grounded: boolean;
  readonly facing: -1 | 1;
  readonly carriedPackageId: string | null;
  readonly msSinceGrounded: number;
  readonly jumpBufferMsRemaining: number;
  // World tick until which the courier is stunned (input ignored). 0 = not stunned.
  readonly stunnedUntilTick: number;
  // World tick from which this courier may shove again (shover cooldown).
  readonly shoveCooldownUntilTick: number;
  // World tick until which this courier cannot be shoved again (anti-stun-lock).
  readonly shoveImmuneUntilTick: number;
}

export function createCourierBody(x: number, y: number): CourierBody {
  return {
    x,
    y,
    velocityX: 0,
    velocityY: 0,
    width: COURIER_WIDTH_PX,
    height: COURIER_HEIGHT_PX,
    grounded: false,
    facing: 1,
    carriedPackageId: null,
    msSinceGrounded: COYOTE_TIME_MS + 1,
    jumpBufferMsRemaining: 0,
    stunnedUntilTick: 0,
    shoveCooldownUntilTick: 0,
    shoveImmuneUntilTick: 0,
  };
}

function applyHorizontalIntent(
  velocityX: number,
  input: TeamInputState,
  dtSeconds: number,
  moveSpeedMultiplier: number,
): number {
  const maxSpeed = MAX_MOVE_SPEED_PX_PER_S * moveSpeedMultiplier;
  const acceleration = MOVE_ACCELERATION_PX_PER_S2 * moveSpeedMultiplier;
  const { left, right } = input;
  if (left && right) {
    if (velocityX > 0) {
      return Math.max(0, velocityX - BRAKE_DECELERATION_PX_PER_S2 * dtSeconds);
    }
    if (velocityX < 0) {
      return Math.min(0, velocityX + BRAKE_DECELERATION_PX_PER_S2 * dtSeconds);
    }
    return 0;
  }

  if (left) {
    return Math.max(-maxSpeed, velocityX - acceleration * dtSeconds);
  }

  if (right) {
    return Math.min(maxSpeed, velocityX + acceleration * dtSeconds);
  }

  if (velocityX > 0) {
    return Math.max(0, velocityX - FRICTION_DECELERATION_PX_PER_S2 * dtSeconds);
  }
  if (velocityX < 0) {
    return Math.min(0, velocityX + FRICTION_DECELERATION_PX_PER_S2 * dtSeconds);
  }
  return 0;
}

function resolveFacing(current: -1 | 1, input: TeamInputState): -1 | 1 {
  if (input.left && !input.right) return -1;
  if (input.right && !input.left) return 1;
  return current;
}

export function stepCourierPhysics(
  courier: CourierBody,
  input: TeamInputState,
  dtSeconds: number,
  staticRects: readonly Rect[],
  moveSpeedMultiplier = 1,
): CourierBody {
  const dtMs = dtSeconds * 1000;

  const velocityX = applyHorizontalIntent(courier.velocityX, input, dtSeconds, moveSpeedMultiplier);
  const facing = resolveFacing(courier.facing, input);

  const jumpBufferMsRemaining = input.jumpPressedThisTick
    ? JUMP_BUFFER_MS
    : Math.max(0, courier.jumpBufferMsRemaining - dtMs);

  const canCoyoteJump = courier.grounded || courier.msSinceGrounded <= COYOTE_TIME_MS;
  const shouldJump = jumpBufferMsRemaining > 0 && canCoyoteJump;

  let velocityY = courier.velocityY;
  if (shouldJump) {
    velocityY = JUMP_VELOCITY_PX_PER_S;
  } else {
    velocityY = Math.min(MAX_FALL_SPEED_PX_PER_S, velocityY + GRAVITY_PX_PER_S2 * dtSeconds);
  }

  const horizontal = resolveHorizontalAxis(courier, velocityX * dtSeconds, staticRects);
  const afterHorizontal: Rect = { ...courier, x: horizontal.position };
  const vertical = resolveVerticalAxis(afterHorizontal, velocityY * dtSeconds, staticRects);

  const grounded = vertical.grounded;

  return {
    ...courier,
    x: horizontal.position,
    y: vertical.position,
    velocityX: horizontal.displacement / dtSeconds,
    velocityY: shouldJump ? JUMP_VELOCITY_PX_PER_S : vertical.displacement / dtSeconds,
    grounded,
    facing,
    msSinceGrounded: grounded ? 0 : courier.msSinceGrounded + dtMs,
    jumpBufferMsRemaining: shouldJump ? 0 : jumpBufferMsRemaining,
  };
}
