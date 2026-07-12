import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { Server, WebSocketTransport } from "colyseus";
import { MatchRoom } from "./rooms/MatchRoom.js";

const DIRNAME = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_STATIC_DIR = path.resolve(DIRNAME, "../../client/dist");

const app = express();
app.use(express.static(CLIENT_STATIC_DIR));

const httpServer = http.createServer(app);
const gameServer = new Server({ transport: new WebSocketTransport({ server: httpServer }) });

gameServer.define("match", MatchRoom);

const port = Number(process.env.PORT ?? 2567);

gameServer.listen(port).then(() => {
  console.log(`Parcel Panic server listening on port ${port}`);
});
