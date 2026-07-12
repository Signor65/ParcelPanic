import type { TeamInputState, TeamRecord } from "@parcel-panic/protocol";

interface TeamKeyBindings {
  readonly left: string;
  readonly right: string;
  readonly jump: string;
  readonly action: string;
}

const BLUE_BINDINGS: TeamKeyBindings = {
  left: "KeyA",
  right: "KeyD",
  jump: "KeyW",
  action: "KeyS",
};

const RED_BINDINGS: TeamKeyBindings = {
  left: "ArrowLeft",
  right: "ArrowRight",
  jump: "ArrowUp",
  action: "ArrowDown",
};

interface TeamKeyState {
  jumpHeld: boolean;
  actionHeld: boolean;
  actionHeldDurationMs: number;
}

function createTeamKeyState(): TeamKeyState {
  return { jumpHeld: false, actionHeld: false, actionHeldDurationMs: 0 };
}

// Mirrors the input mapping a Colyseus room performs for networked play; no gameplay rules here.
export class InputAggregator {
  private readonly heldKeys = new Set<string>();
  private readonly previous: TeamRecord<TeamKeyState> = {
    blue: createTeamKeyState(),
    red: createTeamKeyState(),
  };

  constructor(private readonly target: Window = window) {
    this.target.addEventListener("keydown", this.handleKeyDown);
    this.target.addEventListener("keyup", this.handleKeyUp);
  }

  dispose(): void {
    this.target.removeEventListener("keydown", this.handleKeyDown);
    this.target.removeEventListener("keyup", this.handleKeyUp);
  }

  sample(dtMs: number): TeamRecord<TeamInputState> {
    return {
      blue: this.sampleTeam(BLUE_BINDINGS, this.previous.blue, dtMs),
      red: this.sampleTeam(RED_BINDINGS, this.previous.red, dtMs),
    };
  }

  private sampleTeam(
    bindings: TeamKeyBindings,
    previous: TeamKeyState,
    dtMs: number,
  ): TeamInputState {
    const jumpHeld = this.heldKeys.has(bindings.jump);
    const actionHeld = this.heldKeys.has(bindings.action);

    const jumpPressedThisTick = jumpHeld && !previous.jumpHeld;
    const actionPressedThisTick = actionHeld && !previous.actionHeld;
    const actionReleasedThisTick = !actionHeld && previous.actionHeld;

    // While held, accumulate the charge. On the release tick, report the final
    // accumulated charge (not 0) so the simulation can resolve place vs throw.
    const actionHeldDurationMs = actionHeld
      ? previous.actionHeldDurationMs + dtMs
      : actionReleasedThisTick
        ? previous.actionHeldDurationMs
        : 0;

    previous.jumpHeld = jumpHeld;
    previous.actionHeld = actionHeld;
    previous.actionHeldDurationMs = actionHeld ? actionHeldDurationMs : 0;

    return {
      left: this.heldKeys.has(bindings.left),
      right: this.heldKeys.has(bindings.right),
      jumpPressedThisTick,
      actionPressedThisTick,
      actionReleasedThisTick,
      actionHeldDurationMs,
    };
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    this.heldKeys.add(event.code);
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.heldKeys.delete(event.code);
  };
}
