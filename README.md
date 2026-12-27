# ONE TAKE

A third-person gun-fu action game where every fight looks like a film shot without a cut.
Built in phases. See [PROGRESS.md](PROGRESS.md) for what works today.

## Run it

```
npm install
npm run dev
```

Needs Node 22 and a browser with WebGPU or WebGL2. Add `?renderer=webgl` to the address to force WebGL2.

## Controls

| Action | Keyboard and mouse | Controller |
|---|---|---|
| Move | WASD | Left stick |
| Look | Mouse | Right stick |
| Sprint | Hold Shift | Hold or tap B, or L3 |
| Jump | Space (hold for higher) | A |
| Walk | C to switch | Tilt the stick less |
| Recentre camera | R | R3 |
| Pause | Esc | Start |
| Tuning panel | ` | |

## Check it

| Command | What it does |
|---|---|
| `npm test` | Movement, camera and input tests against the real physics |
| `npm run build` | Type check and production build |
| `npm run check:browser` | Plays the build in a browser on both graphics backends (needs Playwright) |
| `npm run check:motion` | Side-view motion strips and foot-slide numbers in `.shots` (needs Playwright) |

## Where things are

| Folder | Holds |
|---|---|
| `src/player/movementConfig.ts` | Every number behind how movement feels |
| `src/camera/cameraConfig.ts` | Every number behind how the camera feels |
| `src/input/bindings.ts` | Controls |
| `src/world/soundstage.ts` | The test stage, as plain data |
| `src/game.ts` | Connects the systems and runs each frame |
