# Progress

**Play:** https://coder-4847.github.io/One-Take/ (updated after each phase)

**Now:** Phase 2 is ready to test. Phase 3 waits for approval.

| Phase | Status |
|---|---|
| 1. Engine, camera, input, movement | Done |
| 2. Skeleton, animation system, pose editor | Ready to test |
| 3 to 15 | Not started |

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
- Punches are here to judge the motion. They hit nothing until Phase 3, which also adds hit-stop.
- Walk, run and sprint store the left step only. The right step is its mirror, so edits stay symmetrical.
- Feet in those three moves come from step settings, not poses. That is what stops them sliding.
- Editor changes are saved per browser. Clip files in the repository stay the originals.

### Still weak
- The run and sprint are clean but a little generic. They need more of Mara's attitude.
- The guard is quite closed and leans back slightly when seen from the front.
- Her face does not move: no blinking or expressions.
- Jacket and trousers bend with the body but have no cloth motion.
- The ends of the jaw, hair and shoulders still look blocky up close.
- No sound, so punches and steps feel lighter than they should. Phase 11.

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
- Shift only sprints for now. Dodge on Shift and B comes with combat in Phase 3.

### Still weak
- The ledge at the edge of a platform has no grab or climb. Phase 6.

### Not verified
- Feel on a physical controller. Only simulated controller input was tested.
- Frame rate on a real graphics card. Testing ran on a machine without one.
- Showing WebGPU on a real screen. Its images were read back and checked, but that machine cannot display them.
- Firefox and Safari.
