# Progress

**Play:** https://coder-4847.github.io/One-Take/ (updated after each phase)

**Now:** Phase 4 is ready to test. Phase 5 waits for approval.

| Phase | Status |
|---|---|
| 1. Engine, camera, input, movement | Done |
| 2. Skeleton, animation system, pose editor | Done |
| 3. Melee, parry, hit reactions | Done |
| 4. Guns, pickups, throws, disarms | Ready to test |
| 5 to 15 | Not started |

## Phase 4: guns, pickups, throws, disarms

Done when: gun to fist flows without a pause.

### Built
- Pistol, SMG, shotgun and bottle, with their own models, damage, recoil, sound and way of being held.
- Shooting works while running, dodging and between punches. A shot keeps the punch string going.
- One hand button that does the right thing: catch, disarm, throw him, pick up, or throw what she holds. The screen names it first.
- Point-blank shots stay at her ribs and hit harder.
- Empty guns are thrown. They stagger him and bounce up to be caught again. Bottles shatter.
- Disarm by hand, or parry a close shot to knock the gun into the air and catch it.
- Body throw that beats a block, and kicking a gun up from the floor.
- The thug shoots too: he keeps his distance, aims with a thin blue line that turns thick and white just before the shot, then fires. He drops an empty gun.
- He brings a pistol, then fists, then a shotgun, then an SMG. A props table has more.
- Rounds left, a button prompt and an aim mark on screen.
- Six new moves in the pose editor, and weapon numbers in the tuning panel.

### Measured
- Punch and shot strings: no moment of standing idle between blows, and at most 0.42 seconds from one blow to the next.
- A pulled trigger fires within 0.1 seconds.
- His aim shows for 0.8 seconds before the first shot.
- A simulated player who mixes shots, fists and disarms wins in 9 to 18 seconds.
- A whole pistol or SMG magazine from a distance does not finish him, because he starts stepping out of the way.
- A simulated player who mashes only the hand button loses more than 200 health in 45 seconds.

### Decisions
- Shots aim themselves at him when he is roughly in view or close. Away from him they go where the camera looks.
- Bullets ignore a block. Dodging, sprinting across or cover stops them.
- There is no reloading. An empty gun is something to throw.

### Left for later
- Assault rifle, blades, chairs and other melee weapons, parrying bullets with a blade.

### Still weak
- In the body throw her hands do not truly grip his jacket, and he slides in rather than being pulled.
- In a disarm her hands meet the gun only roughly.
- Weapons on the floor or in the air do not touch bodies or loose boxes, except when thrown at him.
- When she punches with the right hand she holds the gun through the punch, with no pistol-whip move of its own.
- Bullets leave no marks on walls.
- Shotgun pellets count as one hit, not one by one.
- Gun sounds are synthetic placeholders.

### Not verified
- Whether it is fun, and how the guns sound.
- Everything listed as not verified in Phase 1.

## Phase 3: melee, parry, hit reactions

Done when: one enemy is fun to fight.

### Built
- Seven attacks for Mara with branching combos, ending in a spin kick, uppercut or sweep.
- Parry, block and dodge. A parry or a clean dodge makes the next hit stronger.
- One thug with a broader body, beanie and beard. Three attacks, each with a clear wind-up and its own warning.
- He learns. Repeat one string and he blocks it, knocks it aside and hits back.
- Balance: worn down by blocks, hits and parries. When it breaks, that fighter is stunned.
- Reactions to the head and body, staggers, and real falls. Both fighters get up from their back or front.
- Hit-stop, camera jolts, slow motion on a knockout, sparks, dust, controller rumble.
- A fight camera that keeps him just off her right shoulder.
- Thin health and balance bars that fade away after a fight, and a "Cut" screen after a defeat.
- 20 new moves in the pose editor, and fight numbers in the tuning panel.

### Measured
- Every attack of his shows for at least 0.45 seconds before it lands.
- A simulated player who parries, dodges and answers wins in 19 to 30 seconds.
- A simulated player who mashes light loses 87 of 100 health on average in one knockout. Mashing heavy costs 55.

### Decisions
- A knocked-out thug gets up for another round, so the fight can be practised without a restart. A knockout gives back 35 health.
- Falling bodies use a small system of points and links made for this game, because it blends in and out of animation cleanly.
- A small set of fight sounds, made in code, came forward from Phase 11. Hits cannot be judged in silence. They are placeholders.
- Mashing can still win one round against this first thug. Later enemies should be stricter.

### Still weak
- Spin kick: the kicking knee is still slightly bent on contact.
- Falling bodies do not collide with each other or with loose boxes.
- Hits land by distance and angle, so a fist can stop a little short of the face or pass slightly into it.
- The thug's face does not react to pain, and neither does hers.
- Sounds are simple and synthetic.
- He does not walk around obstacles. Pillars and boxes can hold him up.

### Not verified
- Whether it is fun. That needs a person. The numbers above only show it is fair.
- How the sounds sound. They were made without being heard.
- Everything listed as not verified in Phase 1.

## Phase 2: skeleton, animation system, pose editor

Done when: walk, run and punch look natural.

### Built
- Mara Vale: one faceted body built in code, with a face, fingers, red jacket and a ponytail that swings.
- One skeleton that every character will share.
- Ten moves stored as data: idle, guard, walk, run, sprint, plant and turn, jump up, falling, jab, cross.
- Blending between moves, leaning into turns, looking where the camera looks, and knees that absorb landings.
- Planted feet stay fixed to the floor, fit stairs and slopes, and step when she turns on the spot.
- Jab and cross with wind-up, fast strike and recovery. A second press chains them.
- Pose editor with timeline, drag handles, sliders, undo, mirroring, and saving. It works on a phone.

### Decisions
- Walk, run and sprint store the left step only. The right step is its mirror, so edits stay symmetrical.
- Feet in those three moves come from step settings, not poses. That is what stops them sliding.
- Editor changes are saved per browser. Clip files in the repository stay the originals.

### Still weak
- The run and sprint are clean but a little generic. They need more of Mara's attitude.
- The guard is quite closed and leans back slightly when seen from the front.
- Her face does not move: no blinking or expressions.
- Jacket and trousers bend with the body but have no cloth motion.
- The ends of the jaw, hair and shoulders still look blocky up close.

### Not verified
- The editor on a real phone. It was tested in a simulated phone browser.
- Everything listed as not verified in Phase 1.

## Phase 1: engine, camera, input, movement

Done when: running feels good on PC and controller.

### Built
- 120 Hz fixed simulation with smooth drawing at any frame rate.
- WebGPU rendering with a WebGL2 fallback, three quality levels, and recovery if the graphics card resets.
- Movement: walk, run, sprint, foot-plant when reversing, variable jump, late and early jump forgiveness, air control, stairs, slopes, sliding off steep slopes, hard landings, pushing loose boxes.
- Camera: over the shoulder, avoids walls and ceilings, widens at sprint, follows behind the runner on a controller.
- Keyboard, mouse and controller, switching live. All combat buttons in the plan are already mapped but do nothing yet.
- Title, pause and settings, all usable with a controller.
- Live tuning panel on the ` key, with a button to copy the values.
- Stage 01, a film soundstage: sprint lane, slalom, 2, 3 and 4 m gaps, stairs, catwalk, 20, 35 and 58 degree slopes, low corridor, boxes.

### Decisions
- The physics body floats above the floor and a separate probe places the feet. The physics engine's own stair and slope handling lost speed and caught on steps.
- Changing shadow quality creates a new light, because resizing a live shadow map breaks in Three.js r188.

### Still weak
- The ledge at the edge of a platform has no grab or climb. Phase 6.

### Not verified
- Feel on a physical controller. Only simulated controller input was tested.
- Frame rate on a real graphics card. Testing ran on a machine without one.
- Showing WebGPU on a real screen. Its images were read back and checked, but that machine cannot display them.
- Firefox and Safari.
