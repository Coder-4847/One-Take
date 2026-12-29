# ONE TAKE

A third-person gun-fu action game where every fight looks like a film shot without a cut.
The story is complete: five chapters, 50 scenes and an ending. [PROGRESS.md](PROGRESS.md) tells how it was built and what is still weak.

## Run it

```
npm install
npm run dev
```

The game opens on the next scene of the story. **Chapters** shows the map and goes back to an earlier scene, **Safehouse** holds training and the practice mat, **Free play** opens any place without the story. An address can hold `?scene=1-4` for a scene, or `?stage=` with `bar`, `roofs`, `sound`, `safehouse` or the name of a file in `src/levels`.

Needs Node 22 and a browser with WebGPU or WebGL2. Add `?renderer=webgl` to the address to force WebGL2.

## Controls

| Action | Keyboard and mouse | Controller |
|---|---|---|
| Move | WASD | Left stick |
| Look | Mouse | Right stick |
| Sprint | Hold Shift | Hold or tap B, or L3 |
| Jump | Space (hold for higher) | A |
| Slide | C while running | B at full speed |
| Vault, hurdle, slide under | Just sprint at it | Just sprint at it |
| Climb, wall run, wall jump | Space at the wall | A at the wall |
| Zip line | E below the line | RB below the line |
| Walk | C to switch | Tilt the stick less |
| Light attack | Left click | X |
| Heavy attack | Right click | Y |
| Parry | Q, just before the hit | LB |
| Block | Hold Q | Hold LB |
| Dodge | Tap Shift in a fight, with a direction | B |
| Shoot, or throw what cannot fire | F (hold for the SMG and rifle, hold and let go for the laser rifle) | RT |
| Catch, disarm, take him down, pick up | E | RB |
| Finish him, when he is nearly beaten | Q + E together | LB + RB |
| Focus: slow time and aim | Hold middle click | Hold LT |
| Leaping punch | Light while sprinting | X while sprinting |
| Flying knee, or charged flying kick | Tap or hold heavy while sprinting | Y while sprinting |
| Recentre camera | R | R3 |
| Pause | Esc or P | Start |
| Tuning panel | ` | |

Every key and button can be changed under **Options, Controls**.

## Fighting

| Press | Move |
|---|---|
| Light, light, light, light | Jab, cross, hook, spin kick |
| Light, heavy | Jab, sweep |
| Light, light, heavy | Jab, cross, uppercut |
| Light, light, light, heavy | Jab, cross, hook, roundhouse |
| Heavy, heavy | Roundhouse, spin kick |
| Light again, soon after | Elbow, body hook, knee, spinning backfist |
| Heavy again, soon after | Leg kick, roundhouse |
| Away from him + light, or heavy | Spinning backfist, or push kick |
| Sideways + light, or heavy | Body hook, or leg kick |

Heavy after any light attack branches into a kick, an uppercut or a sweep. Try them all.

- **Gold star:** a punch. Parry it, and your next hit does more.
- **Red ring:** a kick that breaks through a block. Dodge it, or stop it with a heavy attack.
- **Blue line:** he is aiming. When it turns white he fires. Dodge, sprint across, get behind cover, or step in and take the gun.
- **Q + E on screen:** he is nearly beaten. Press both to finish him.
- Repeat one string, or one button, and he learns to block it, knock it aside and hit back.
- The thin gold bar is balance. When it fills, that fighter is stunned.

## The take

Four groups of men, in a new order each time. The grade at the end counts, from most to least: not getting hit, using different moves, then speed and reading him (parries, dodges, takedowns, finishers).

- Throw or kick a man into a table to put him through it.
- A fresh man may break your grab. Hit him first, or parry.
- The two big men swing through light punches. Use heavy ones, or parry.

## The story

Five chapters have ten scenes each: seven fights, two set pieces and a boss. Winning opens the next one.

1. **Cold Open:** a night market in the rain.
2. **Suburbia:** gardens and houses. Fences, glass and thin walls break.
3. **Last Stop:** a station and a moving train. Hold Q when the brakes scream, and duck (Shift) or slide (C) when the lamps on the roof turn red.
4. **Deadwood:** a forest in fog. Watch the ground for traps, and the bushes for movement.
5. **Freight:** a container port in a storm. Leave the red lane when the horn sounds, hold Q when the wind draws breath, and use a shock baton on machines.

- New controls are taught one at a time in the first scenes. All of them are on the pause screen.
- After a defeat the scene starts again, a little kinder each time. **Options** has easy, normal and hard. Hard never gets kinder.
- Knock men into stoves and fire barrels to burn them. Boiling pots can be thrown. Fire burns Mara too, but less.
- Catchers fight with long poles. Get past the tip, or take the pole.

## Safehouse and progress

The safehouse opens after the first scene you win. Walk up to a place in it and press E (RB), or use the menu.

- **Training:** style points buy eighteen upgrades in three rows. Every scene pays its best take, up to 100 points. You can forget everything and choose again for free.
- **The mat:** choose any move from the list and practise it. Its keys light up as you hit them. Your partner can stand still, only attack, or fight back.
- **Wardrobe:** ten jackets, earned with grades and wins.
- **The screen** picks a scene, and **the shutter** goes on with the story.

There are three saves, in that browser only. **Saved games** can write one to a file and read it again somewhere else.

After the tenth scene of a chapter its ending runs over the film of your last fight. After the fifth chapter the story is over and the full credits follow.

## Photo mode

Pause and choose **Photo mode**. Time stands still and the camera is free: WASD and the mouse move it, Space and C go up and down, Q and E zoom, a right click makes the background soft, and a left click saves the picture to your downloads. P goes back.

## Options

- **Sound:** separate volumes for everything, music, fight and surroundings. The music builds up with your combo.
- **Accessibility:** size and ground of captions, colours without red and green, weaker flashes, press once instead of holding for sprint, block and Focus, a slower game, and more time for a parry.

## Graphics

**Graphics** in the options has four presets: low, medium, high and ultra. Every part can also be set alone, and changes show at once.

- The first choice comes from the name of the graphics card. The page shows which card the browser uses. A laptop with two cards may give the browser the slow one: choose the fast one for the browser in the graphics settings of Windows.
- **Hold 60 frames** makes the picture a little coarser when frames take too long.
- **Show frame rate** puts the number in the corner.

## Focus

- Different moves fill the blue meter under your health. The same move again gives less, then nothing.
- Hold middle click (LT) to slow time. Look at his head, a hand or a leg, then attack or shoot.
- Head: heavy damage. Hand: he drops his weapon. Leg: he goes down.
- Finish a man next to a wall, a table or a roof edge, and she often uses it.

## Your film

When a take is over, press E (RB) to watch it as a film. E changes between one long take and cuts, Space (A) pauses, Esc (Start) closes. The pause menu shows the last 75 seconds.

## Parkour

- Keep moving. Each move started soon after the last adds to the flow counter and makes her a little faster.
- Sprint at a wall and press Space to climb it, or run up it if it is tall. Jump along a wall to run on it. Space again kicks off it.
- Hold a direction when you land from high up and she rolls. Stand still and she takes the shock in her legs.
- Slide into a man to take his legs away. Attack in the air above him for a dive kick.
- She can shoot in a slide, on a wall and on the zip line.
- Knock a man off a roof and he is out. Fall yourself and you lose 12 health.
- You can run past a man. He stays on his roof.

## Weapons

All of them lie on the two tables of the training stage.

| Weapon | What is special |
|---|---|
| Katana | Long reach. Four-cut strings, a running cut, and a parry that sends bullets back |
| Knife | The fastest blows |
| Shock baton | Heavy swings that break his balance |
| Wok | Same swings. Hold block and it stops bullets |
| Riot shield | Shoves, a rim swing and a ramming run. Hold block and it stops bullets |
| Shuriken | F throws one of eight. They stick, and can be parried back, by both of you |
| Pistol, revolver | Quick shots, or five that knock him over |
| SMG, rifle, shotgun | Hold, hold, or get close |
| Laser pistol | Recharges by itself |
| Laser rifle | Hold F to charge, let go to fire. Recharges slowly |
| Pole | The longest reach: swings, thrusts, a slam and a running vault |
| Bottle | Breaks on him |
| Boiling pot | Scalds everybody where it bursts |

- Light and heavy attacks use the hand weapon you hold. F throws it.
- Hand weapons wear out. The marks under the name show how many blows are left.
- Q + E with a hand weapon has its own finishers.

- Shoot any time: running, dodging, or between punches. The punch string continues after the shot.
- Point the stick at someone and attack to switch to him. A parry turns to whoever strikes next by itself.
- A shield stops everything from the front. Use heavy attacks, go low, get behind him, or take it with E.
- Arrows show who is out of sight. Yellow means an attack is coming, red means dodge it.
- On the training stage, the menu sets how many opponents you face.
- Press E close to an armed thug to take his gun. If his hands are empty, E takes him down, even through a block. There are three takedowns, and they take turns.
- Parry a close shot and his gun flies up. Press E to catch it.
- Only the lasers refill. Throw the empty gun, then take another.
- He learns to sidestep if you only shoot.

## Level editor

Open it from the title or pause menu. It works with a mouse or by touch. Playing needs a keyboard or a controller.

1. Start with an empty street, an empty room, or a copy of a finished level.
2. Choose a part on the shelf, then click where it should go. Signs and pipes go onto walls, small things onto tables.
3. Drag it to move it. The panel changes its size, colour, direction and kind.
4. **Level** sets light, size, walls, ground and weather. **Opponents** sets who comes, and whether they wait or use the doors.
5. **Check** names anything that is in the way. Then press **Play**.

Houses, pipes, posters, cables and litter around your parts are added by themselves. "Small detail" sets how much.

Levels save themselves in that browser only. **Save file** keeps one for good. **Copy link** lets somebody else play it. To add a level to the game, put its file in `src/levels`: it appears in the menu by itself.

Shortcuts: R turns, arrows move one step, Ctrl+D copies, Delete removes, Ctrl+Z undoes, F goes closer, Shift+click places several, Alt while dragging moves in small steps.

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
| `npm run check:browser` | Plays the build in a browser on both graphics backends. Add `-- roofs` for the rooftops or `-- bar` for the noodle bar (needs Playwright) |
| `npm run check:editor` | Uses the pose editor at desktop and phone size (needs Playwright) |
| `npm run check:level` | Builds, shares and plays levels with real clicks and touches. Add `-- desk`, `-- phone` or `-- play` for one part (needs Playwright) |
| `npm run check:story` | Goes through the story from the slate to the boss. Add `-- flow`, `-- places`, `-- moments`, `-- later`, `-- photo` or `-- phone` for one part (needs Playwright) |
| `npm run check:menu` | Goes from the title through every chapter to its end, and uses the safehouse, saves and options. Add `-- credits` (chapter 1), `-- chapter2` to `-- chapter5`, `-- home` or `-- options` for one part (needs Playwright) |
| `npm run check:motion -- move` | Motion strips in `.shots`. Sets: `move` (also prints foot slide), `look`, `light`, `heavy`, `thug`, `falls`, `guns`, `hands`, `run`, `close`, `kicks`, `leaps`, `takedowns`, `finishers`, `flow`, `ends`, `turns`, `enemy`, `katana`, `katana2`, `knife`, `club`, `stars`, `beams`, `armed`, `last` (needs Playwright) |

## Where things are

| Folder | Holds |
|---|---|
| `src/player/movementConfig.ts` | Every number behind how movement feels |
| `src/camera/cameraConfig.ts` | Every number behind how the camera feels |
| `src/input/bindings.ts` | Controls |
| `src/world/soundstage.ts` | The test stage, as plain data |
| `src/world/rooftops.ts` | The rooftops: houses, obstacles, opponents, zip line and light, as plain data |
| `src/render/roofSet.ts` | The city: windows with rooms behind them, market, crowd, signs, sky, rain |
| `src/render/surfaces.ts` | Brick, concrete, plaster, metal, wood, tar and tiles, drawn in code |
| `src/player/parkour.ts` | Every parkour move. Its numbers are in `parkourConfig.ts` |
| `src/world/noodleBar.ts` | The noodle bar: layout, doors, breakable things and light, as plain data |
| `src/world/breakables.ts` | What breaks, and when |
| `src/render/barSet.ts` | Rain, neon, steam, lamps and the wet floor |
| `src/combat/take.ts` | Everyone who can turn up, the groups they come in, and the grade |
| `src/combat/crowd.ts` | Who may attack when, and every number that keeps a group fair |
| `src/combat/foe.ts` | One opponent and his place in the group |
| `src/combat/thug.ts` | How the enemy thinks |
| `src/anim/clips` | Every move, as plain data |
| `src/anim/` | Skeleton, blending, foot and hand placement |
| `src/combat/moves.ts` | Every attack, combo and fight rule, as plain data |
| `src/combat/` | Fight rules, the thug's decisions, falling bodies |
| `src/combat/duets.ts` | Every takedown and finisher: positions, blows and grips, as plain data |
| `src/combat/stunt.ts` | Plays moves for two bodies in step |
| `src/combat/focus.ts` | The Focus meter, aiming, and what aimed blows do |
| `src/film/recorder.ts` | Writes down everything seen and heard in a take |
| `src/film/director.ts` | Camera setups, choice of shots and slow motion, as rules and plain data |
| `src/film/player.ts` | Plays the film |
| `src/audio/filmScore.ts` | The film's music, made in code |
| `src/anim/inertia.ts` | Carries momentum from one move into the next |
| `src/anim/contact.ts` | Puts hands and feet on what they touch |
| `src/combat/weapons.ts` | Every weapon and what the thug brings, as plain data |
| `src/combat/gunplay.ts` | Shooting, catching, disarming and throwing |
| `src/anim/holdLayer.ts` | Arms and wrists for held weapons |
| `src/render/weaponMeshes.ts` | Weapon models |
| `src/render/fightEffects.ts` | Sparks, muzzle flashes, warnings and dust |
| `src/audio/fightSounds.ts` | Every sound of the fight, made in code from several layers |
| `src/audio/tunes.ts` | The music of every place, as plain data |
| `src/audio/gameScore.ts` | Plays it, one instrument after the other as the fight heats up |
| `src/audio/soundtrack.ts` | How much of the band plays, and when |
| `src/audio/mixer.ts` | Volumes, echo of the place, and what gives way to what |
| `src/audio/ambience.ts` | Rain, crowds, machines, and the sounds of the menu |
| `src/ui/` | Menu pages, and everything on the screen in a fight |
| `src/story/progress.ts` | Saves, style points and difficulty |
| `src/story/upgrades.ts` | What style points buy, as plain data |
| `src/story/moveList.ts` | The move list and how each move is practised, as plain data |
| `src/story/safehouse.json` | The safehouse, a level like any other |
| `src/player/characterMesh.ts` | Bodies, faces and clothes of Mara and the thug |
| `src/story/chapters.ts` | Chapters and scenes: place, opponents, lines and lessons, as plain data. Later chapters are in `src/story/script/` |
| `src/ui/chapterMaps.ts` | The drawn map of each chapter |
| `src/audio/chapterTunes.ts` | Music of the later chapters |
| `src/story/` | What is kept between scenes, lessons, captions and goals |
| `src/combat/cranes.ts` | Loads that swing across the floor |
| `src/combat/ride.ts` | What moves under everybody: train, ship, wind |
| `src/render/port.ts` | Containers, ship steel, cranes, the sea and lightning |
| `src/film/photo.ts` | The camera of photo mode |
| `src/combat/heat.ts` | Fire and boiling soup |
| `src/core/graphics.ts` | Graphics presets, the first guess, and what holds the frame rate |
| `src/render/volumetric.ts` | Light that shines through haze |
| `src/levels/` | Levels of the game, one file each |
| `src/level/format.ts` | What a level file holds, and how a damaged one is put right |
| `src/level/parts/` | Every part a level can be made of. Add one here and it is on the shelf |
| `src/level/moods.ts` | The light of a level |
| `src/level/build.ts` | Turns a level into a stage |
| `src/level/check.ts` | Finds what is in the way |
| `src/render/levelSet.ts` | Houses, walls, ceilings, wet ground and small detail around a level |
| `src/combat/nav.ts` | How opponents find their way round walls |
| `src/editor/` | Level editor and pose editor |
| `src/game.ts` | Connects the systems and runs each frame |
