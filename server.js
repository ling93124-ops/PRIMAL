const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { WebSocketServer, WebSocket } = require("ws");

const PORT = Number(process.env.PORT || 8080);
const ROOT = path.join(__dirname, "public");
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon"
};

const rooms = new Map();
const clientData = new Map();
const ROOM_LIMIT = 12;
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function send(socket, payload) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
}

function makeCode() {
  let code;
  do {
    code = "";
    for (let i = 0; i < 5; i++) code += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
  } while (rooms.has(code));
  return code;
}

function safeName(value) {
  return String(value || "Primal").replace(/[^a-zA-Z0-9 _-]/g, "").trim().slice(0, 16) || "Primal";
}

function leaveRoom(socket) {
  const data = clientData.get(socket);
  if (!data || !data.room) return;
  const room = rooms.get(data.room);
  if (room) {
    room.players.delete(data.id);
    for (const peer of room.sockets) send(peer, { type: "player_left", id: data.id });
    room.sockets.delete(socket);
    if (room.sockets.size === 0) rooms.delete(data.room);
    else broadcastRoom(room, { type: "room_info", code: data.room, count: room.sockets.size, mode: room.mode });
  }
  data.room = null;
}

function broadcastRoom(room, payload, except) {
  for (const peer of room.sockets) if (peer !== except) send(peer, payload);
}

function roomInfo(room) {
  return {
    type: "room_joined",
    code: room.code,
    count: room.sockets.size,
    mode: room.mode,
    players: Array.from(room.players.values())
  };
}

function joinRoom(socket, code, name) {
  const room = rooms.get(String(code || "").toUpperCase().trim());
  if (!room) return send(socket, { type: "error", message: "That room code was not found." });
  if (room.sockets.size >= ROOM_LIMIT) return send(socket, { type: "error", message: "That room is full (12 players max)." });
  leaveRoom(socket);
  const data = clientData.get(socket);
  data.room = room.code;
  data.name = safeName(name);
  room.sockets.add(socket);
  room.players.set(data.id, { id: data.id, name: data.name, state: null });
  send(socket, roomInfo(room));
  broadcastRoom(room, { type: "player_joined", player: { id: data.id, name: data.name } }, socket);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://" + (req.headers.host || "localhost"));
  if (url.pathname === "/healthz") {
    res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    return res.end(JSON.stringify({ ok: true, service: "PRIMAL", rooms: rooms.size, players: clientData.size }));
  }
  if (url.pathname === "/api/status") {
    res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    return res.end(JSON.stringify({ game: "PRIMAL", protocol: "websocket", rooms: rooms.size, players: clientData.size }));
  }

  let pathname;
  try { pathname = decodeURIComponent(url.pathname); }
  catch { res.writeHead(400); return res.end("Bad request"); }
  if (pathname === "/") pathname = "/index.html";
  const filePath = path.resolve(ROOT, "." + pathname);
  if (!filePath.startsWith(ROOT + path.sep) && filePath !== path.join(ROOT, "index.html")) {
    res.writeHead(403); return res.end("Forbidden");
  }
  fs.readFile(filePath, (error, buffer) => {
    if (error) {
      res.writeHead(error.code === "ENOENT" ? 404 : 500, { "content-type": "text/plain; charset=utf-8" });
      return res.end(error.code === "ENOENT" ? "Not found" : "Server error");
    }
    res.writeHead(200, {
      "content-type": MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream",
      "cache-control": path.extname(filePath) === ".html" ? "no-cache" : "public, max-age=3600"
    });
    res.end(buffer);
  });
});

const wss = new WebSocketServer({ server, path: "/multiplayer" });

wss.on("connection", (socket) => {
  const id = crypto.randomUUID();
  clientData.set(socket, { id, room: null, name: "Primal" });
  send(socket, { type: "connected", id });

  socket.on("message", (raw) => {
    if (raw.length > 16000) return send(socket, { type: "error", message: "Message too large." });
    let message;
    try { message = JSON.parse(raw.toString()); }
    catch { return send(socket, { type: "error", message: "Invalid message." }); }
    const data = clientData.get(socket);
    if (!data) return;
    if (message.type === "create_room") {
      leaveRoom(socket);
      const code = makeCode();
      const room = { code, sockets: new Set([socket]), players: new Map(), mode: "TAG" };
      rooms.set(code, room);
      data.room = code;
      data.name = safeName(message.name);
      room.players.set(id, { id, name: data.name, state: null });
      return send(socket, roomInfo(room));
    }
    if (message.type === "join_room") return joinRoom(socket, message.code, message.name);
    if (message.type === "leave_room") {
      leaveRoom(socket);
      return send(socket, { type: "left_room" });
    }
    if (message.type === "player_state") {
      const room = rooms.get(data.room);
      if (!room) return;
      const player = room.players.get(id);
      if (!player) return;
      const state = message.state;
      if (!state || !Array.isArray(state.position) || state.position.length !== 3) return;
      const cleanVector = (v) => v.slice(0, 3).map(n => Number.isFinite(Number(n)) ? Math.max(-10000, Math.min(10000, Number(n))) : 0);
      player.state = {
        position: cleanVector(state.position),
        head: cleanVector(Array.isArray(state.head) ? state.head : [0, 1.6, 0]),
        rotation: cleanVector(Array.isArray(state.rotation) ? state.rotation : [0, 0, 0]),
        hands: Array.isArray(state.hands) ? state.hands.slice(0, 2).map(h => cleanVector(Array.isArray(h) ? h : [0, 0, 0])) : []
      };
      broadcastRoom(room, { type: "player_state", id, state: player.state }, socket);
      return;
    }
    if (message.type === "mode_vote") {
      const room = rooms.get(data.room);
      const modes = ["TAG", "HIDE & SEEK", "HUNT", "SANDBOX"];
      if (!room || !modes.includes(message.mode)) return;
      room.mode = message.mode;
      broadcastRoom(room, { type: "mode_changed", mode: room.mode });
    }
  });

  socket.on("close", () => {
    leaveRoom(socket);
    clientData.delete(socket);
  });
  socket.on("error", () => {
    leaveRoom(socket);
    clientData.delete(socket);
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log("PRIMAL server listening on port " + PORT);
});