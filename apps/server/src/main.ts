import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { Server, WebSocketTransport } from "colyseus";
import { loadLevelFromFile } from "@parcel-panic/levels/loader";
import { MatchRoom } from "./rooms/MatchRoom.js";

const DIRNAME = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_STATIC_DIR = path.resolve(DIRNAME, "../../client/dist");
const LEVEL_PATH = path.resolve(DIRNAME, "../../../levels/main-street.json");

async function main(): Promise<void> {
  const level = await loadLevelFromFile(LEVEL_PATH);

  const app = express();
  app.use(express.static(CLIENT_STATIC_DIR));

  const httpServer = http.createServer(app);
  const gameServer = new Server({ transport: new WebSocketTransport({ server: httpServer }) });

  gameServer.define("match", MatchRoom, { level });

  const port = Number(process.env.PORT ?? 2567);
  await gameServer.listen(port);
  console.log(`Parcel Panic server listening on port ${port}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
