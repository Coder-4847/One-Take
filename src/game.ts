import { FixedStep } from './core/fixedStep';
import { clamp, damp, lerp, lerpAngle, smooth } from './core/math';
import { loadSettings, saveSettings } from './core/settings';
import { Input } from './input/input';
import { createFloorProbe, createWorld, TICK } from './physics/physics';
import { SOUNDSTAGE } from './world/soundstage';
import { buildColliders, buildProps } from './world/stageGeometry';
import { MOVEMENT } from './player/movementConfig';
import { PlayerController, type MoveIntent } from './player/playerController';
import { createFighter, MARA } from './player/characterMesh';
import { Animator, type AnimatorInput } from './anim/animator';
import { ClipLibrary } from './anim/library';
import { CAMERA } from './camera/cameraConfig';
import { blendShots, CameraRig, titleShot, type Shot } from './camera/cameraRig';
import { Stage3D } from './render/renderer';
import { buildPropMeshes, buildStageMesh } from './render/stageMesh';
import type { PoseEditor } from './editor/poseEditor';
import { Hud } from './ui/hud';
import { Menu } from './ui/menu';
import { TuningPanel } from './ui/tuningPanel';

type Mode = 'title' | 'playing' | 'paused' | 'editor';
const INTRO_SECONDS = 1.1;

const safeStorage = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

export async function createGame(canvas: HTMLCanvasElement, ui: HTMLElement, onFatal: (message: string) => void) {
  const params = new URLSearchParams(location.search);
  const settings = loadSettings();
  const view = new Stage3D(canvas, params.get('renderer') === 'webgl');
  await view.init(settings.quality);
  view.onLost = () => {
    // WebGL2 is the safer choice after a WebGPU failure. If that fails too, say so.
    if (view.backend === 'WebGPU') location.replace('?renderer=webgl');
    else onFatal('The graphics card stopped responding. Reload the page to continue.');
  };

  const stage = SOUNDSTAGE;
  const world = createWorld();
  buildColliders(world, stage);
  const props = buildProps(world, stage);
  const propHome = props.map((b) => ({ p: { ...b.translation() }, r: { ...b.rotation() } }));
  const propPrevious = props.map((b) => ({ p: b.translation(), r: b.rotation() }));
  const propMeshes = buildPropMeshes(stage);

  const [sx, sy, sz] = stage.spawn.at;
  const spawn = { x: sx, y: sy, z: sz, facing: (stage.spawn.facing * Math.PI) / 180 };
  const player = new PlayerController(world, MOVEMENT, spawn);
  world.step();

  const clips = new ClipLibrary(safeStorage());
  const { rig: body } = createFighter(MARA);
  const animator = new Animator(body, clips, createFloorProbe(world, player.collider));
  view.scene.add(buildStageMesh(stage), body.root, ...propMeshes);

  const input = new Input(canvas);
  const hud = new Hud(ui);
  const tuning = new TuningPanel(ui);
  const clock = new FixedStep(TICK);

  let mode: Mode = 'title';
  let time = 0;
  let intro = 0;
  let introFrom: Shot | null = null;
  let walkToggle = false;
  let sprintLatch = false;
  let jumpArmed = false;
  let fps = 60;
  let frames: number[] = [];

  const intent: MoveIntent = { x: 0, z: 0, sprint: false, walk: false, jumpHeld: false };
  const pose: AnimatorInput = { ...spawn, speed: 0, verticalSpeed: 0, turnSpeed: 0, grounded: true, state: 'idle', lookYaw: spawn.facing, lookPitch: 0 };
  const rig = new CameraRig(world, CAMERA, pose);
  animator.snap(pose);

  player.onLand = (speed) => {
    animator.land(speed);
    rig.land(speed);
    if (settings.rumble && speed > 5) input.rumble(clamp((speed - 4) / 12, 0, 0.8), 0.25, 90);
  };

  const restart = () => {
    player.respawn();
    props.forEach((b, i) => {
      b.setTranslation(propHome[i].p, false);
      b.setRotation(propHome[i].r, false);
      b.setLinvel({ x: 0, y: 0, z: 0 }, false);
      b.setAngvel({ x: 0, y: 0, z: 0 }, false);
      b.sleep();
      propPrevious[i] = propHome[i];
    });
    Object.assign(pose, spawn, { speed: 0, verticalSpeed: 0, turnSpeed: 0, lookYaw: spawn.facing, lookPitch: 0 });
    rig.reset(pose);
    animator.snap(pose);
  };

  const play = () => {
    if (mode === 'playing') return;
    if (mode === 'title') {
      introFrom = titleShot(pose, time);
      intro = 0;
      hud.showHints();
    }
    mode = 'playing';
    jumpArmed = false;
    input.releaseAll();
    menu.show('hidden');
    ui.classList.add('playing');
    canvas.focus({ preventScroll: true });
    if (input.device === 'keyboard') void input.lock();
  };
  const pause = () => {
    if (mode !== 'playing') return;
    mode = 'paused';
    input.unlock();
    input.releaseAll();
    ui.classList.remove('playing');
    menu.show('paused');
  };

  let editor: PoseEditor | null = null;
  const openEditor = async () => {
    if (mode === 'editor' || mode === 'playing') return;
    mode = 'editor';
    menu.show('hidden');
    ui.classList.add('editing');
    restart();
    body.root.visible = true;
    body.root.rotation.z = 0;
    try {
      const { PoseEditor } = await import('./editor/poseEditor');
      editor = new PoseEditor({
        camera: view.camera, scene: view.scene, canvas, ui, rig: body, clips,
        close: () => closeEditor(false),
        play: () => closeEditor(true),
      });
    } catch (error) {
      // Usually an old tab after an update. The rest of the game still works.
      console.error(error);
      closeEditor(false);
    }
  };
  const closeEditor = (andPlay: boolean) => {
    editor?.dispose();
    editor = null;
    ui.classList.remove('editing');
    restart();
    mode = 'title';
    if (andPlay) play();
    else menu.show('title');
  };

  const menu = new Menu(ui, settings, {
    start: play,
    restart: () => {
      restart();
      play();
    },
    editor: () => void openEditor(),
    settingsChanged: () => {
      saveSettings(settings);
      view.setQuality(settings.quality);
    },
  });
  input.onDeviceChange = (d) => hud.setDevice(d);

  // Escape releases the mouse in the browser before we see the key, so losing the lock is the pause.
  document.addEventListener('pointerlockchange', () => {
    if (!input.locked && input.device === 'keyboard' && !tuning.open) pause();
  });
  document.addEventListener('visibilitychange', () => document.hidden && pause());
  canvas.addEventListener('mousedown', () => {
    if (mode === 'playing' && !input.locked) void input.lock();
  });
  window.addEventListener('resize', () => view.resize());
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Backquote' || e.repeat || mode === 'editor') return;
    void tuning.toggle();
    if (tuning.open) input.unlock();
    else if (mode === 'playing') void input.lock();
  });

  const readIntent = () => {
    if (input.wasPressed('walk')) walkToggle = !walkToggle;
    const { x, y } = input.move;
    const amount = Math.hypot(x, y);
    // On a controller a tap of sprint keeps going until the stick is released.
    if (input.device === 'gamepad' && input.wasPressed('sprint') && amount > 0.5) sprintLatch = true;
    if (amount < 0.4 || input.device !== 'gamepad') sprintLatch = false;
    const sin = Math.sin(rig.yaw), cos = Math.cos(rig.yaw);
    intent.x = sin * y - cos * x;
    intent.z = cos * y + sin * x;
    intent.sprint = input.isHeld('sprint') || sprintLatch;
    intent.walk = walkToggle && !intent.sprint;
    // The A press that chose "Start" must not also make her jump.
    if (!input.isHeld('jump')) jumpArmed = true;
    intent.jumpHeld = input.isHeld('jump') && jumpArmed;
    if (input.wasPressed('jump') && jumpArmed) player.queueJump();
    if (input.wasPressed('recenter')) rig.recenter();
    if (input.wasPressed('light') && player.grounded && player.state !== 'pivot') animator.punch();
    // A preview of punches for judging the animation. Real combat rules come in Phase 3.
    if (animator.attack) {
      intent.x *= 0.3;
      intent.z *= 0.3;
      intent.sprint = false;
    }
  };

  const tick = (dt: number) => {
    props.forEach((b, i) => (propPrevious[i] = { p: b.translation(), r: b.rotation() }));
    player.tick(dt, intent);
    world.step();
    if (player.current.y < -5) restart();
  };

  const frame = (dt: number) => {
    time += dt;
    input.poll();

    if (mode === 'editor') {
      if (input.wasPressed('pause') && document.activeElement?.tagName !== 'INPUT') closeEditor(false);
      editor?.frame(dt);
      view.render();
      return;
    }
    if (mode === 'playing') {
      if (input.wasPressed('pause')) pause();
    } else {
      const command = input.menuCommand(dt);
      if (input.wasPressed('pause') && mode === 'paused') play();
      else if (command) menu.command(command);
    }

    let alpha = 1;
    if (mode === 'playing') {
      rig.look({
        mouseX: input.mouseLook.x, mouseY: input.mouseLook.y, stickX: input.stickLook.x, stickY: input.stickLook.y,
        mouseSensitivity: settings.mouseSensitivity, stickSensitivity: settings.stickSensitivity,
        invertY: settings.invertY, usingStick: input.device === 'gamepad',
      }, dt);
      readIntent();
      alpha = clock.advance(dt, tick);

      const a = player.previous, b = player.current;
      pose.x = lerp(a.x, b.x, alpha);
      pose.y = lerp(a.y, b.y, alpha);
      pose.z = lerp(a.z, b.z, alpha);
      pose.facing = lerpAngle(a.facing, b.facing, alpha);
      pose.speed = player.speed;
      pose.verticalSpeed = player.velocity.y;
      pose.turnSpeed = damp(pose.turnSpeed, player.turnSpeed, 0.04, dt);
      pose.grounded = player.grounded;
      pose.state = player.state;
      pose.lookYaw = rig.yaw;
      pose.lookPitch = rig.pitch;
      propMeshes.forEach((m, i) => {
        const p = props[i].translation(), r = props[i].rotation(), q = propPrevious[i];
        m.position.set(lerp(q.p.x, p.x, alpha), lerp(q.p.y, p.y, alpha), lerp(q.p.z, p.z, alpha));
        m.quaternion.set(q.r.x, q.r.y, q.r.z, q.r.w).slerp(m.quaternion.clone().set(r.x, r.y, r.z, r.w), alpha);
      });
    }
    // Time stands still on pause, but the title keeps breathing.
    if (mode !== 'paused') {
      animator.update(dt, pose);
      rig.update(pose, settings.fieldOfView, settings.cameraMotion, dt);
    }

    let shot: Shot = rig;
    if (mode === 'title') shot = titleShot(pose, time);
    else if (introFrom) {
      if (mode === 'playing') intro += dt / INTRO_SECONDS;
      shot = blendShots(introFrom, rig, pose, smooth(intro));
      if (intro >= 1) introFrom = null;
    }
    const cam = view.camera;
    cam.position.set(shot.position.x, shot.position.y, shot.position.z);
    cam.lookAt(shot.lookAt.x, shot.lookAt.y, shot.lookAt.z);
    if (Math.abs(cam.fov - shot.fov) > 0.01) {
      cam.fov = shot.fov;
      cam.updateProjectionMatrix();
    }
    // Squeezed against a wall the camera would sit inside her head, so hide the body.
    body.root.visible = mode === 'title' || !!introFrom || rig.armLength > 0.62;

    hud.update(dt, mode === 'playing', input.device === 'keyboard' && !input.locked && !tuning.open);
    frames.push(dt * 1000);
    if (frames.length >= 30) {
      fps = 1000 / (frames.reduce((s, f) => s + f, 0) / frames.length);
      tuning.update({ fps, worstFrame: Math.max(...frames), state: player.state, speed: player.speed, height: player.current.y, backend: view.backend, animation: animator.describe() });
      frames = [];
    }
    view.render();
  };

  // Place everything once before the first image.
  propMeshes.forEach((m, i) => {
    m.position.copy(props[i].translation());
    m.quaternion.copy(props[i].rotation());
  });

  return { view, player, animator, rig, input, frame, pose, clips, getMode: () => mode, getEditor: () => editor, restart, getFps: () => fps };
}

export type Game = Awaited<ReturnType<typeof createGame>>;
