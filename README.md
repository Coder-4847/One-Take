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
| Punch | Left click (again for the second punch) | X |
| Recentre camera | R | R3 |
| Pause | Esc | Start |
| Tuning panel | ` | |

## Pose editor

Open it from the title or pause menu. It works with a mouse or by touch.

1. Pick a move. It plays in a loop.
2. Pause, then pick a key on the timeline.
3. Tap a marker on her body, or a name in the list. Drag the handles or use the sliders.
4. Press **Try in game**.

Edits save themselves in that browser only. To make one permanent, use **Copy move** or **Download** and replace the file in `src/anim/clips`.

Shortcuts: Space plays, `[` and `]` step through keys, Ctrl+Z undoes, Delete removes a key.

## Check it

| Command | What it does |
|---|---|
| `npm test` | Movement, camera, animation and editor tests against the real physics |
| `npm run build` | Type check and production build |
| `npm run check:browser` | Plays the build in a browser on both graphics backends (needs Playwright) |
| `npm run check:editor` | Uses the pose editor at desktop and phone size (needs Playwright) |
| `npm run check:motion -- move` | Motion strips in `.shots`. Sets: `move` (also prints foot slide), `fight`, `look` (needs Playwright) |

## Where things are

| Folder | Holds |
|---|---|
| `src/player/movementConfig.ts` | Every number behind how movement feels |
| `src/camera/cameraConfig.ts` | Every number behind how the camera feels |
| `src/input/bindings.ts` | Controls |
| `src/world/soundstage.ts` | The test stage, as plain data |
| `src/anim/clips` | Every move, as plain data |
| `src/anim/` | Skeleton, blending, foot and hand placement |
| `src/player/characterMesh.ts` | Mara's body, face and clothes |
| `src/editor/` | Pose editor |
| `src/game.ts` | Connects the systems and runs each frame |
