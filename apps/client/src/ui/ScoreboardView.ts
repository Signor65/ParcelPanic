import type { TeamRecord } from "@parcel-panic/protocol";

export class ScoreboardView {
  private readonly blueElement: HTMLElement;
  private readonly redElement: HTMLElement;

  constructor(document: Document) {
    const blueElement = document.getElementById("score-blue");
    const redElement = document.getElementById("score-red");
    if (blueElement === null || redElement === null) {
      throw new Error("Scoreboard DOM elements are missing");
    }
    this.blueElement = blueElement;
    this.redElement = redElement;
  }

  render(deliveries: TeamRecord<number>): void {
    this.blueElement.textContent = String(deliveries.blue);
    this.redElement.textContent = String(deliveries.red);
  }
}
