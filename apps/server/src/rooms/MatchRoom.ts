import { Room } from "colyseus";

export class MatchRoom extends Room {
  override maxClients = 8;

  override onCreate(): void {
    this.state = {};
  }

  override onJoin(): void {
    // Team assignment, control ownership, and authoritative simulation
    // are wired up in a later milestone.
  }

  override onLeave(): void {
    // Reconnection seat reservation is wired up in a later milestone.
  }
}
