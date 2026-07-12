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
