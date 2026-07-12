import { describe, expect, it } from "vitest";
import type { TeamInputState } from "@parcel-panic/protocol";
import { createCourierBody, stepCourierPhysics } from "../CourierSimulation.js";
import {
  BRAKE_DECELERATION_PX_PER_S2,
  COYOTE_TIME_MS,
  FRICTION_DECELERATION_PX_PER_S2,
  JUMP_VELOCITY_PX_PER_S,
  MOVE_ACCELERATION_PX_PER_S2,
} from "../constants.js";
import type { Rect } from "../collision/aabb.js";

const FLOOR: Rect = { x: 0, y: 400, width: 1000, height: 40 };
const DT_SECONDS = 1 / 60;

function noInput(overrides: Partial<TeamInputState> = {}): TeamInputState {
  return {
    left: false,
    right: false,
    jumpPressedThisTick: false,
    actionPressedThisTick: false,
    actionReleasedThisTick: false,
    actionHeldDurationMs: 0,
    ...overrides,
  };
}

function groundedCourier(velocityX = 0) {
  const base = createCourierBody(100, 400 - 64);
  return { ...base, grounded: true, velocityX, msSinceGrounded: 0 };
}

describe("stepCourierPhysics", () => {
  it("accelerates horizontally while right is held", () => {
    const courier = groundedCourier(0);
    const result = stepCourierPhysics(courier, noInput({ right: true }), DT_SECONDS, [FLOOR]);
    expect(result.velocityX).toBeCloseTo(MOVE_ACCELERATION_PX_PER_S2 * DT_SECONDS, 5);
    expect(result.facing).toBe(1);
  });

  it("accelerates in the negative direction while left is held", () => {
    const courier = groundedCourier(0);
    const result = stepCourierPhysics(courier, noInput({ left: true }), DT_SECONDS, [FLOOR]);
    expect(result.velocityX).toBeCloseTo(-MOVE_ACCELERATION_PX_PER_S2 * DT_SECONDS, 5);
    expect(result.facing).toBe(-1);
  });

  it("decelerates due to friction when no direction is held", () => {
    const courier = groundedCourier(100);
    const result = stepCourierPhysics(courier, noInput(), DT_SECONDS, [FLOOR]);
    expect(result.velocityX).toBeCloseTo(100 - FRICTION_DECELERATION_PX_PER_S2 * DT_SECONDS, 5);
  });

  it("brakes harder than friction when left and right are held simultaneously", () => {
    const courier = groundedCourier(100);
    const braked = stepCourierPhysics(courier, noInput({ left: true, right: true }), DT_SECONDS, [
      FLOOR,
    ]);
    const frictioned = stepCourierPhysics(courier, noInput(), DT_SECONDS, [FLOOR]);

    expect(braked.velocityX).toBeCloseTo(100 - BRAKE_DECELERATION_PX_PER_S2 * DT_SECONDS, 5);
    expect(braked.velocityX).toBeLessThan(frictioned.velocityX);
  });

  it("never lets braking overshoot past zero velocity", () => {
    const courier = groundedCourier(5);
    const result = stepCourierPhysics(courier, noInput({ left: true, right: true }), DT_SECONDS, [
      FLOOR,
    ]);
    expect(result.velocityX).toBe(0);
  });

  it("jumps immediately when grounded and jump is pressed", () => {
    const courier = groundedCourier(0);
    const result = stepCourierPhysics(courier, noInput({ jumpPressedThisTick: true }), DT_SECONDS, [
      FLOOR,
    ]);
    expect(result.velocityY).toBe(JUMP_VELOCITY_PX_PER_S);
    expect(result.grounded).toBe(false);
  });

  it("does not repeat the jump while the input stays pressed across ticks", () => {
    const courier = groundedCourier(0);
    const jumping = stepCourierPhysics(
      courier,
      noInput({ jumpPressedThisTick: true }),
      DT_SECONDS,
      [FLOOR],
    );
    const nextTick = stepCourierPhysics(jumping, noInput(), DT_SECONDS, [FLOOR]);
    expect(nextTick.velocityY).toBeGreaterThan(jumping.velocityY);
  });

  it("allows a coyote-time jump shortly after leaving the ground", () => {
    const courier = { ...groundedCourier(0), grounded: false, msSinceGrounded: COYOTE_TIME_MS - 5 };
    const result = stepCourierPhysics(courier, noInput({ jumpPressedThisTick: true }), DT_SECONDS, [
      FLOOR,
    ]);
    expect(result.velocityY).toBe(JUMP_VELOCITY_PX_PER_S);
  });

  it("rejects a jump once coyote time has fully expired", () => {
    const courier = {
      ...groundedCourier(0),
      grounded: false,
      msSinceGrounded: COYOTE_TIME_MS + 50,
    };
    const result = stepCourierPhysics(courier, noInput({ jumpPressedThisTick: true }), DT_SECONDS, [
      FLOOR,
    ]);
    expect(result.velocityY).not.toBe(JUMP_VELOCITY_PX_PER_S);
  });

  it("buffers a jump pressed just before landing so it fires once grounded", () => {
    const airborneCourier = {
      ...createCourierBody(100, 400 - 64 - 5),
      velocityY: 300,
      grounded: false,
      msSinceGrounded: COYOTE_TIME_MS + 200,
    };
    const buffered = stepCourierPhysics(
      airborneCourier,
      noInput({ jumpPressedThisTick: true }),
      DT_SECONDS,
      [],
    );
    expect(buffered.grounded).toBe(false);
    expect(buffered.jumpBufferMsRemaining).toBeGreaterThan(0);

    const landingTick = stepCourierPhysics(buffered, noInput(), DT_SECONDS, [FLOOR]);
    expect(landingTick.grounded).toBe(true);

    const jumpTick = stepCourierPhysics(landingTick, noInput(), DT_SECONDS, [FLOOR]);
    expect(jumpTick.velocityY).toBe(JUMP_VELOCITY_PX_PER_S);
  });
});
