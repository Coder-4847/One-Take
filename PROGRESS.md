# Progress

**Play:** https://coder-4847.github.io/One-Take/ (updated after each phase)

**Now:** Phase 1 is done. Phase 2 is being built.

| Phase | Status |
|---|---|
| 1. Engine, camera, input, movement | Done |
| 2. Skeleton, animation system, pose editor | In progress |
| 3 to 15 | Not started |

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
- Mara's body is a stand-in with simple coded motion, enough to judge speed and weight. Phase 2 replaces it.
- The physics body floats above the floor and a separate probe places the feet. The physics engine's own stair and slope handling lost speed and caught on steps.
- Changing shadow quality creates a new light, because resizing a live shadow map breaks in Three.js r188.
- Shift only sprints for now. Dodge on Shift and B comes with combat in Phase 3.

### Still weak
- Feet do not adapt to stairs and slopes, and there is no turn-in-place step. Phase 2.
- Mara's face, hands and hair are placeholders. Phase 2.
- The sprint foot slips slightly on the ground, about 0.2 m/s at 7.8 m/s.
- No sound at all, so steps and landings feel lighter than they should. Phase 11.
- The ledge at the edge of a platform has no grab or climb. Phase 6.

### Not verified
- Feel on a physical controller. Only simulated controller input was tested.
- Frame rate on a real graphics card. Testing ran on a machine without one.
- Showing WebGPU on a real screen. Its images were read back and checked, but that machine cannot display them.
- Firefox and Safari.
