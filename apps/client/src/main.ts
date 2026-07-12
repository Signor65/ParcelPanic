import Phaser from "phaser";
import { MainScene } from "./scenes/MainScene.js";

new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game-root",
  width: 960,
  height: 540,
  backgroundColor: "#1c2030",
  scene: [MainScene],
});
