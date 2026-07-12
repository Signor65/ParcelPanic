import { SIMULATION_TICKS_PER_SECOND } from "@parcel-panic/config";

export const MAX_ACTIVE_PLAYERS = 8;
export const PLAYERS_PER_TEAM = 4;

// A disconnected player's seat is held this long for reconnection before it is freed.
export const RECONNECT_WINDOW_TICKS = 30 * SIMULATION_TICKS_PER_SECOND; // ~30 seconds

// Per-seat input message rate cap (messages per rolling one-second window of sim ticks).
export const MAX_INPUT_MESSAGES_PER_SECOND = 40;

export const ROOM_CODE_LENGTH = 6;
// Unambiguous alphabet (no O/0, I/1) for spoken/typed room codes.
export const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
