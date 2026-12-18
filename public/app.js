import * as THREE from "three";

const byId = (id) => document.getElementById(id);
const toast = (message) => {
  const el = byId("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("show"), 2600);
};

let socket;
let playerId = null;
let roomCode = null;
let playerName = "Primal";
let roomCount = 0;
const remotePlayers = new Map();
const worldColliders = [];
const clock = new THREE.Clock();
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x10251b);
scene.fog = new THREE.FogExp2(0x10251b, 0.018);

const camera = new THREE.PerspectiveCamera(76, window.innerWidth / window.innerHeight, 0.05, 450);
camera.position.set(0, 1.62, 4);
const rig = new THREE.Group();
rig.position.set(0, 0, 4);
rig.add(camera);
scene.add(rig);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
renderer.shadowMap.enabled = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
byId("game").appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xbde9c1, 0x17251a, 2.0));
const sun = new THREE.DirectionalLight(0xd7efb3, 2.1);
sun.position.set(-18, 30, 14);
scene.add(sun);

const mat = (color, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness });
const moss = mat(0x355d37);
const deepMoss = mat(0x1e3c2a);
const bark = mat(0x493b27);
const stone = mat(0x566456);
const glow = new THREE.MeshStandardMaterial({ color: 0xc8f05a, emissive: 0x5c8523, emissiveIntensity: 1.4, roughness: 0.5 });
const dark = mat(0x15251b);

const floor = new THREE.Mesh(new THREE.CylinderGeometry(56, 64, 3, 48), mat(0x243d2a));
floor.position.y = -2.05;
scene.add(floor);
const ground = new THREE.Mesh(new THREE.CircleGeometry(54, 64), mat(0x294831));
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.52;
scene.add(ground);

function addRock(x, y, z, sx, sy, sz, material = stone, solid = true) {
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), material);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.rotation.set(Math.random() * 0.5, Math.random() * 3, Math.random() * 0.5);
  scene.add(mesh);
  if (solid) worldColliders.push({ center: mesh.position.clone(), radius: Math.max(sx, sy, sz) * 1.08 });
  return mesh;
}
function addTree(x, z, scale = 1) {
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35 * scale, 0.7 * scale, 5 * scale, 7), bark);
  trunk.position.set(x, 2.0 * scale, z);
  trunk.rotation.z = (Math.random() - 0.5) * 0.14;
  scene.add(trunk);
  const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(2.4 * scale, 1), moss);
  crown.position.set(x, 5.2 * scale, z);
  crown.scale.y = 1.15;
  scene.add(crown);
  worldColliders.push({ center: new THREE.Vector3(x, 2.5 * scale, z), radius: 1.0 * scale });
}
for (let i = 0; i < 34; i++) {
  const angle = (i / 34) * Math.PI * 2;
  const radius = 30 + Math.random() * 13;
  addTree(Math.cos(angle) * radius, Math.sin(angle) * radius, 0.75 + Math.random() * 1.05);
}
for (let i = 0; i < 26; i++) {
  const angle = Math.random() * Math.PI * 2;
  const radius = 7 + Math.random() * 21;
  addRock(Math.cos(angle) * radius, -0.15, Math.sin(angle) * radius, 0.8 + Math.random() * 1.7, 0.5 + Math.random(), 0.8 + Math.random() * 1.6, i % 4 ? stone : moss);
}

function addPlatform(x, y, z, sx, sy, sz, color = 0x425c3b) {
  const geometry = new THREE.BoxGeometry(sx, sy, sz);
  const mesh = new THREE.Mesh(geometry, mat(color));
  mesh.position.set(x, y, z);
  mesh.castShadow = false;
  scene.add(mesh);
  worldColliders.push({ center: mesh.position.clone(), radius: Math.sqrt(sx * sx + sy * sy + sz * sz) * 0.52 });
  const rim = new THREE.Mesh(new THREE.BoxGeometry(sx * 1.01, 0.06, sz * 1.01), glow);
  rim.position.set(x, y + sy / 2, z);
  scene.add(rim);
}
addPlatform(-5, 1.3, -5, 5.5, 0.5, 4.2, 0x41593d);
addPlatform(4.5, 3.1, -8, 4.2, 0.5, 4.2, 0x3e593c);
addPlatform(10, 5.2, -12, 4, 0.5, 4, 0x3e593c);
addPlatform(-11, 2.3, -11, 4, 0.5, 5, 0x3c563a);
addPlatform(-15, 4.6, -16, 3.6, 0.5, 3.6, 0x3c563a);

const cave = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.8, 8, 32, Math.PI), mat(0x344c39));
cave.position.set(0, 1.2, -27);
cave.rotation.z = Math.PI;
scene.add(cave);
const caveLight = new THREE.PointLight(0x9be64e, 22, 23);
caveLight.position.set(0, 2.1, -31);
scene.add(caveLight);

function makeTextSprite(text, color = "#d9f4b4") {
  const canvas = document.createElement("canvas");
  canvas.width = 512; canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, 512, 128);
  ctx.font = "900 64px Arial";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = color; ctx.fillText(text, 256, 64);
  const texture = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }));
  sprite.scale.set(6, 1.5, 1);
  return sprite;
}
const sign = makeTextSprite("PRIMAL / THE JUNGLE");
sign.position.set(0, 5.6, -8);
scene.add(sign);
const signBase = new THREE.Mesh(new THREE.BoxGeometry(8, 3.1, 0.42), dark);
signBase.position.set(0, 3.7, -8);
scene.add(signBase);
const signGlow = new THREE.Mesh(new THREE.BoxGeometry(8.1, 0.08, 0.5), glow);
signGlow.position.set(0, 2.1, -7.95);
scene.add(signGlow);

const arenaRing = new THREE.Mesh(new THREE.TorusGeometry(6.7, 0.08, 8, 64), glow);
arenaRing.rotation.x = Math.PI / 2;
arenaRing.position.set(0, -0.43, -8);
scene.add(arenaRing);

function createHand(color = 0x8c583d) {
  const group = new THREE.Group();
  const skin = mat(color);
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), skin);
  palm.scale.set(1, 0.65, 1.15);
  group.add(palm);
  for (let i = 0; i < 3; i++) {
    const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.16, 3, 6), skin);
    finger.position.set((i - 1) * 0.085, -0.025, -0.18);
    finger.rotation.x = -0.23;
    group.add(finger);
  }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.11, 3, 6), skin);
  thumb.position.set(-0.15, 0.01, -0.04);
  thumb.rotation.z = -0.7;
  group.add(thumb);
  return group;
}

const controllers = [];
const grips = [];
const handAnchors = [null, null];
const handPositions = [new THREE.Vector3(), new THREE.Vector3()];
const handLast = [new THREE.Vector3(), new THREE.Vector3()];
const handHeld = [false, false];
for (let i = 0; i < 2; i++) {
  const controller = renderer.xr.getController(i);
  controller.userData.index = i;
  controller.addEventListener("selectstart", () => { handHeld[i] = true; });
  controller.addEventListener("selectend", () => { handHeld[i] = false; handAnchors[i] = null; });
  controller.addEventListener("squeezestart", () => { handHeld[i] = true; });
  controller.addEventListener("squeezeend", () => { handHeld[i] = false; handAnchors[i] = null; });
  rig.add(controller);
  controllers.push(controller);
  const grip = renderer.xr.getControllerGrip(i);
  grip.add(createHand(i === 0 ? 0x996145 : 0x86543a));
  rig.add(grip);
  grips.push(grip);
}

function handTouchesWorld(position) {
  if (position.y < 0.12) return true;
  for (const collider of worldColliders) {
    if (position.distanceTo(collider.center) < collider.radius + 0.22) return true;
  }
  return false;
}

const remoteMaterial = mat(0x9c6546);
function createRemoteAvatar(name) {
  const group = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.65, 5, 8), remoteMaterial);
  torso.position.y = 0.9;
  group.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), remoteMaterial);
  head.position.y = 1.65;
  group.add(head);
  const left = createHand(0x9c6546); left.position.set(-0.45, 0.9, 0.1); group.add(left);
  const right = createHand(0x9c6546); right.position.set(0.45, 0.9, 0.1); group.add(right);
  const label = makeTextSprite(name.toUpperCase(), "#f0ffd7");
  label.scale.set(2.6, 0.65, 1); label.position.y = 2.25; group.add(label);
  scene.add(group);
  return { group, head, left, right };
}
function setRemoteState(id, state) {
  if (id === playerId || !state) return;
  let avatar = remotePlayers.get(id);
  if (!avatar) {
    avatar = createRemoteAvatar("PLAYER");
    remotePlayers.set(id, avatar);
  }
  if (Array.isArray(state.position)) avatar.group.position.set(...state.position);
  if (Array.isArray(state.head)) avatar.head.position.set(state.head[0], state.head[1], state.head[2]);
  if (Array.isArray(state.rotation)) avatar.group.rotation.set(...state.rotation);
  if (Array.isArray(state.hands)) {
    if (state.hands[0]) avatar.left.position.set(...state.hands[0]);
    if (state.hands[1]) avatar.right.position.set(...state.hands[1]);
  }
}
function removeRemote(id) {
  const avatar = remotePlayers.get(id);
  if (!avatar) return;
  scene.remove(avatar.group);
  remotePlayers.delete(id);
}

function connectSocket() {
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  socket = new WebSocket(protocol + "//" + location.host + "/multiplayer");
  socket.addEventListener("open", () => {
    byId("server-status").textContent = "ONLINE";
    byId("server-status").previousElementSibling.style.background = "#c8f05a";
    if (roomCode) socket.send(JSON.stringify({ type: "join_room", code: roomCode, name: playerName }));
  });
  socket.addEventListener("close", () => {
    byId("server-status").textContent = "RECONNECTING";
    setTimeout(connectSocket, 1800);
  });
  socket.addEventListener("error", () => { byId("server-status").textContent = "OFFLINE"; });
  socket.addEventListener("message", (event) => {
    let msg;
    try { msg = JSON.parse(event.data); } catch { return; }
    if (msg.type === "connected") playerId = msg.id;
    if (msg.type === "room_joined") {
      roomCode = msg.code;
      roomCount = msg.count || 1;
      byId("room-info").textContent = "ROOM " + roomCode + " · " + roomCount + " PLAYER" + (roomCount === 1 ? "" : "S");
      byId("hud-room").textContent = "ROOM " + roomCode;
      byId("player-count").textContent = roomCount + " PLAYERS";
      (msg.players || []).forEach(p => { if (p.id !== playerId && p.state) setRemoteState(p.id, p.state); });
      toast("You're in room " + roomCode);
    }
    if (msg.type === "room_info") {
      roomCount = msg.count || 1;
      byId("room-info").textContent = "ROOM " + msg.code + " · " + roomCount + " PLAYERS";
      byId("player-count").textContent = roomCount + " PLAYERS";
    }
    if (msg.type === "player_joined") toast((msg.player.name || "A player") + " joined your room");
    if (msg.type === "player_left") removeRemote(msg.id);
    if (msg.type === "player_state") setRemoteState(msg.id, msg.state);
    if (msg.type === "mode_changed") toast("Mode selected: " + msg.mode);
    if (msg.type === "left_room") {
      roomCode = null;
      roomCount = 0;
      byId("room-info").textContent = "Not in a room yet.";
      byId("player-count").textContent = "0 PLAYERS";
      for (const id of remotePlayers.keys()) removeRemote(id);
    }
    if (msg.type === "error") toast(msg.message);
  });
}
connectSocket();

function sendSocket(data) {
  if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data));
  else toast("Connecting to multiplayer...");
}
function getName() {
  playerName = byId("player-name").value.trim().slice(0, 16) || "Primal";
  return playerName;
}
byId("create-room").addEventListener("click", () => {
  getName();
  sendSocket({ type: "create_room", name: playerName });
});
byId("join-room").addEventListener("click", () => {
  getName();
  const code = byId("room-code").value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
  if (code.length !== 5) return toast("Enter a 5-character room code.");
  sendSocket({ type: "join_room", code, name: playerName });
});
byId("room-code").addEventListener("input", (event) => {
  event.target.value = event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
});
byId("leave-room").addEventListener("click", () => sendSocket({ type: "leave_room" }));

let velocity = new THREE.Vector3();
const keys = {};
window.addEventListener("keydown", (e) => { keys[e.code] = true; });
window.addEventListener("keyup", (e) => { keys[e.code] = false; });
let pointerLocked = false;
renderer.domElement.addEventListener("click", () => {
  if (!renderer.xr.isPresenting && !pointerLocked) renderer.domElement.requestPointerLock?.();
});
document.addEventListener("pointerlockchange", () => { pointerLocked = document.pointerLockElement === renderer.domElement; });
document.addEventListener("mousemove", (e) => {
  if (pointerLocked && !renderer.xr.isPresenting) {
    rig.rotation.y -= e.movementX * 0.002;
    camera.rotation.x = Math.max(-1.25, Math.min(1.25, camera.rotation.x - e.movementY * 0.002));
  }
});

let lastNetworkSend = 0;
function updateDesktop(dt) {
  if (renderer.xr.isPresenting) return;
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(rig.quaternion);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(rig.quaternion);
  const move = new THREE.Vector3();
  if (keys.KeyW || keys.ArrowUp) move.add(forward);
  if (keys.KeyS || keys.ArrowDown) move.sub(forward);
  if (keys.KeyD || keys.ArrowRight) move.add(right);
  if (keys.KeyA || keys.ArrowLeft) move.sub(right);
  if (move.lengthSq()) {
    move.normalize().multiplyScalar((keys.ShiftLeft ? 7 : 4) * dt);
    rig.position.add(move);
  }
  velocity.y -= 9.5 * dt;
  rig.position.y += velocity.y * dt;
  if (rig.position.y < 0) { rig.position.y = 0; velocity.y = 0; }
  if (keys.Space && rig.position.y <= 0.001) velocity.y = 5.2;
}

function updateVRMovement(dt) {
  if (!renderer.xr.isPresenting) return;
  let push = new THREE.Vector3();
  let active = 0;
  for (let i = 0; i < 2; i++) {
    controllers[i].updateMatrixWorld(true);
    grips[i].getWorldPosition(handPositions[i]);
    if (handHeld[i]) {
      if (!handAnchors[i] && handTouchesWorld(handPositions[i])) handAnchors[i] = handPositions[i].clone();
      if (handAnchors[i]) {
        const delta = handAnchors[i].clone().sub(handPositions[i]);
        push.add(delta);
        active++;
      }
    } else handAnchors[i] = null;
    handLast[i].copy(handPositions[i]);
  }
  if (active > 0) {
    push.multiplyScalar(1 / active);
    rig.position.add(push);
    velocity.copy(push).multiplyScalar(Math.min(1 / Math.max(dt, 0.001), 22));
  } else {
    velocity.y -= 9.0 * dt;
    rig.position.addScaledVector(velocity, dt);
    velocity.multiplyScalar(Math.pow(0.08, dt));
  }
  if (rig.position.y < 0) {
    rig.position.y = 0;
    if (velocity.y < 0) velocity.y = 0;
  }
}

function sendPlayerState(now) {
  if (!roomCode || now - lastNetworkSend < 66 || !socket || socket.readyState !== WebSocket.OPEN) return;
  lastNetworkSend = now;
  const head = new THREE.Vector3();
  camera.getWorldPosition(head);
  head.sub(rig.position);
  const rotation = new THREE.Euler().setFromQuaternion(rig.quaternion, "YXZ");
  const hands = grips.map(g => {
    const p = new THREE.Vector3();
    g.getWorldPosition(p);
    return p.sub(rig.position).toArray();
  });
  sendSocket({
    type: "player_state",
    state: {
      position: rig.position.toArray(),
      head: head.toArray(),
      rotation: [rotation.x, rotation.y, rotation.z],
      hands
    }
  });
}

byId("start-vr").addEventListener("click", async () => {
  if (!navigator.xr) return toast("WebXR isn't available here. Open this on a compatible VR browser over HTTPS.");
  try {
    const supported = await navigator.xr.isSessionSupported("immersive-vr");
    if (!supported) return toast("Immersive VR isn't supported by this browser/device.");
    const session = await navigator.xr.requestSession("immersive-vr", {
      requiredFeatures: ["local-floor"],
      optionalFeatures: ["bounded-floor", "hand-tracking"]
    });
    camera.position.set(0, 0, 0);
    camera.rotation.set(0, 0, 0);
    rig.position.set(0, 0, 0);
    rig.rotation.set(0, 0, 0);
    await renderer.xr.setSession(session);
    byId("menu").style.display = "none";
    byId("hud").hidden = false;
    toast("Welcome to the jungle. Squeeze a controller to grab.");
    session.addEventListener("end", () => {
      camera.position.set(0, 1.62, 4);
      camera.rotation.set(0, 0, 0);
      rig.position.set(0, 0, 4);
      rig.rotation.set(0, 0, 0);
      byId("menu").style.display = "flex";
      byId("hud").hidden = true;
    });
  } catch (error) {
    console.error(error);
    toast("VR could not start: " + (error.message || "check the browser permission prompt"));
  }
});

const raycaster = new THREE.Raycaster();
window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
});

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.04);
  updateDesktop(dt);
  updateVRMovement(dt);
  sendPlayerState(performance.now());
  renderer.render(scene, camera);
});

fetch("/api/status").then(r => r.json()).then(data => {
  byId("server-status").textContent = "ONLINE";
  byId("player-count").textContent = data.players + " PLAYERS";
}).catch(() => { byId("server-status").textContent = "OFFLINE"; });

