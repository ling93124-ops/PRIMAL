# PRIMAL

An original browser-first VR multiplayer game built for Meta Quest Browser with WebXR.

## Run locally

1. Install Node.js 20 or newer.
2. Open this folder in a terminal.
3. Run `npm install`.
4. Run `npm start`.
5. Open `http://localhost:8080` on your computer. For Quest testing, deploy to HTTPS or use a secure local tunnel.

## Current playable foundation

- WebXR immersive VR entry for compatible browsers.
- Arm-swing locomotion prototype using controller grip / select input.
- Three-finger baboon-style hands and upper-body first-person presentation.
- Stylized jungle lobby with climbable surfaces and a practice area.
- WebSocket room creation and joining with short room codes.
- Live remote-player position replication.
- Desktop WASD fallback and a health endpoint for hosting.

## Controls

- VR: squeeze / press a controller while touching a surface, then move your arm to push off.
- Desktop: WASD to move, mouse to look, Shift to move faster.
- Create a room and share its code, or enter a friend's code to join.

## Hosting

The app listens on `process.env.PORT` and serves both the game and WebSocket endpoint from one Node process, which is suitable for Railway. Connect this repository to a Railway service and deploy the `main` branch. The generated HTTPS Railway domain can be opened in Meta Quest Browser.

## Important scope note

This repository is the first functional foundation, not a finished AAA game. The locomotion and networking are real prototypes, but they still need repeated headset testing, latency tuning, anti-cheat validation, animation/model work, persistence, moderation, voice, and the full game-mode/economy systems.