import type { InputAction } from "./enums.js";

export interface InputChangedMessage {
  readonly action: InputAction;
  readonly pressed: boolean;
  readonly sequence: number;
  readonly clientTimeMs: number;
}

// Client -> server: toggle the sender's ready state in the lobby.
export interface ReadyMessage {
  readonly ready: boolean;
}

// Names for the room's client<->server message channels.
export const MESSAGE_TYPES = {
  input: "input",
  ready: "ready",
  start: "start",
  snapshot: "snapshot",
} as const;
