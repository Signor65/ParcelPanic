import type { InputAction } from "./enums.js";

export interface InputChangedMessage {
  readonly action: InputAction;
  readonly pressed: boolean;
  readonly sequence: number;
  readonly clientTimeMs: number;
}
