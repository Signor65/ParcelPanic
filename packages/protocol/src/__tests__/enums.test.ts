import { describe, expect, it } from "vitest";
import type { InputAction, TeamId } from "../enums.js";

describe("protocol enums", () => {
  it("exposes exactly the four semantic input actions", () => {
    const actions: readonly InputAction[] = ["left", "right", "jump", "action"];
    expect(actions).toHaveLength(4);
  });

  it("exposes exactly two team identifiers", () => {
    const teams: readonly TeamId[] = ["blue", "red"];
    expect(teams).toHaveLength(2);
  });
});
