import { SIMULATION_TICKS_PER_SECOND } from "@parcel-panic/config";

export const TICKS_PER_SECOND = SIMULATION_TICKS_PER_SECOND;
export const FIXED_DT_MS = 1000 / TICKS_PER_SECOND;
export const FIXED_DT_SECONDS = FIXED_DT_MS / 1000;
export const MAX_CATCH_UP_STEPS = 5;

export const GRAVITY_PX_PER_S2 = 2200;
export const MAX_FALL_SPEED_PX_PER_S = 1200;

export const MOVE_ACCELERATION_PX_PER_S2 = 2200;
export const MAX_MOVE_SPEED_PX_PER_S = 260;
export const FRICTION_DECELERATION_PX_PER_S2 = 1800;
export const BRAKE_DECELERATION_PX_PER_S2 = 3400;

export const JUMP_VELOCITY_PX_PER_S = -620;
export const COYOTE_TIME_MS = 110;
export const JUMP_BUFFER_MS = 110;

export const COURIER_WIDTH_PX = 40;
export const COURIER_HEIGHT_PX = 64;

export const PACKAGE_SIZE_PX = 22;
export const PICKUP_RANGE_PX = 52;
export const CARRY_ANCHOR_OFFSET_Y_PX = -46;

// Range within which the action player can press a pedestrian-crossing button.
export const BUTTON_PRESS_RANGE_PX = 56;

// Throw charging: a carry-action release below the minimum charge places gently;
// at or above it the package is thrown. Charge is capped at the maximum.
export const THROW_MIN_CHARGE_MS = 350;
export const THROW_MAX_CHARGE_MS = 900;

// Throw speed scales linearly with charge across the [min, max] charge band.
export const THROW_MIN_SPEED_PX_PER_S = 360;
export const THROW_MAX_SPEED_PX_PER_S = 720;
// Upward launch component as a fraction of the throw speed (negative Y is up).
export const THROW_LAUNCH_VERTICAL_RATIO = 0.5;

// Thrown-package flight: limited bounce and a rest threshold below which it settles.
export const PACKAGE_RESTITUTION = 0.4;
export const PACKAGE_REST_SPEED_PX_PER_S = 50;
export const PACKAGE_BOUNCE_HORIZONTAL_DAMPING = 0.7;

// Vehicle collision: couriers are knocked back and stunned; vehicles are unaffected.
export const STUN_DURATION_TICKS = TICKS_PER_SECOND; // ~1 second
export const COLLISION_IMPULSE_PX_PER_S = 280;
export const COLLISION_UPWARD_IMPULSE_PX_PER_S = 360;

// Shove: an empty-handed action near the opposing courier applies a facing-directional
// impulse whose strength grows with the shover's movement speed. No stun; the target gets a
// short immunity window (anti-stun-lock) and the shover a cooldown.
export const SHOVE_RANGE_PX = 58;
export const SHOVE_COOLDOWN_TICKS = 30; // ~0.5s before the shover can shove again
export const SHOVE_IMMUNITY_TICKS = 30; // ~0.5s before the target can be shoved again
export const SHOVE_BASE_IMPULSE_PX_PER_S = 210;
export const SHOVE_SPEED_FACTOR = 0.6; // added impulse per px/s of shover speed
export const SHOVE_UPWARD_IMPULSE_PX_PER_S = 140;
export const SHOVE_DROP_SPEED_THRESHOLD_PX_PER_S = 150; // shover speed needed to knock a parcel loose

// A package gently placed inside a protected zone cannot be stolen by the other team until
// this many ticks have passed.
export const PACKAGE_PROTECTION_TICKS = 5 * TICKS_PER_SECOND;

// Package condition. Damage from an impact is (impactSpeed - threshold) scaled by a per-speed
// factor and the package's fragility, so a gentle placement (~0 speed) does no damage.
export const PACKAGE_MAX_CONDITION = 100;
export const DAMAGE_SPEED_THRESHOLD_PX_PER_S = 100;
export const DAMAGE_PER_IMPACT_SPEED = 0.3;
export const PACKAGE_RESPAWN_DELAY_TICKS = 2 * TICKS_PER_SECOND; // ~2 seconds
