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
| Light attack | Left click | X |
| Heavy attack | Right click | Y |
| Parry | Q, just before the hit | LB |
| Block | Hold Q | Hold LB |
| Dodge | Tap Shift in a fight, with a direction | B |
| Shoot, or throw an empty gun or bottle | F (hold for the SMG) | RT |
| Catch, disarm, throw him, pick up | E | RB |
| Recentre camera | R | R3 |
| Pause | Esc | Start |
| Tuning panel | ` | |

## Fighting

| Press | Move |
|---|---|
| Light, light, light, light | Jab, cross, hook, spin kick |
| Light, heavy | Jab, sweep |
| Light, light, heavy | Jab, cross, uppercut |
| Light, light, light, heavy | Jab, cross, hook, roundhouse |
| Heavy, heavy | Roundhouse, spin kick |

- **Gold star:** a punch. Parry it, and your next hit does more.
- **Red ring:** a kick that breaks through a block. Dodge it, or stop it with a heavy attack.
- **Blue line:** he is aiming. When it turns white he fires. Dodge, sprint across, get behind cover, or step in and take the gun.
- Repeat one string and he learns to block it, knock it aside and hit back.
- The thin gold bar is balance. When it fills, that fighter is stunned.

## Weapons

- Shoot any time: running, dodging, or between punches. The punch string continues after the shot.
- Press E close to an armed thug to take his gun. If his hands are empty, E throws him, even through a block.
- Parry a close shot and his gun flies up. Press E to catch it.
- There is no reload. Throw the empty gun, then take another.
- He learns to sidestep if you only shoot.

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
| `npm test` | Movement, camera, animation, fight and editor tests against the real physics |
| `npm run build` | Type check and production build |
| `npm run check:browser` | Plays the build in a browser on both graphics backends (needs Playwright) |
| `npm run check:editor` | Uses the pose editor at desktop and phone size (needs Playwright) |
| `npm run check:motion -- move` | Motion strips in `.shots`. Sets: `move` (also prints foot slide), `look`, `light`, `heavy`, `thug`, `falls`, `guns`, `hands`, `run` (needs Playwright) |

## Where things are

| Folder | Holds |
|---|---|
| `src/player/movementConfig.ts` | Every number behind how movement feels |
| `src/camera/cameraConfig.ts` | Every number behind how the camera feels |
| `src/input/bindings.ts` | Controls |
| `src/world/soundstage.ts` | The test stage, as plain data |
| `src/anim/clips` | Every move, as plain data |
| `src/anim/` | Skeleton, blending, foot and hand placement |
| `src/combat/moves.ts` | Every attack, combo and fight rule, as plain data |
| `src/combat/` | Fight rules, the thug's decisions, falling bodies |
| `src/combat/weapons.ts` | Every weapon and what the thug brings, as plain data |
| `src/combat/gunplay.ts` | Shooting, catching, disarming and throwing |
| `src/anim/holdLayer.ts` | Arms and wrists for held weapons |
| `src/render/weaponMeshes.ts` | Weapon models |
| `src/render/fightEffects.ts` | Sparks, muzzle flashes, warnings and dust |
| `src/audio/fightSounds.ts` | Temporary fight sounds, made in code |
| `src/player/characterMesh.ts` | Bodies, faces and clothes of Mara and the thug |
| `src/editor/` | Pose editor |
| `src/game.ts` | Connects the systems and runs each frame |
