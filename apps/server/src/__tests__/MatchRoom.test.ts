import { describe, expect, it } from "vitest";
import { MatchRoom } from "../rooms/MatchRoom.js";

describe("MatchRoom", () => {
  it("caps capacity at eight players", () => {
    const room = new MatchRoom();
    expect(room.maxClients).toBe(8);
  });
});
