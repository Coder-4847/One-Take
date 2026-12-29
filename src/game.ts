import type { BoneName } from './anim/skeleton';
import { NOODLE_BAR, ROOM } from './world/noodleBar';
import { Breakables } from './world/breakables';
import { FragileMeshes } from './render/fragileMeshes';
import { buildBarSet } from './render/barSet';
import { buildRoofSet } from './render/roofSet';
import { ROOFTOPS } from './world/rooftops';
import { PhotoCamera, savePicture } from './film/photo';
import { PhotoHud } from './ui/photoHud';
import { buildLevelSet } from './render/levelSet';
import { buildLevel } from './level/build';
import { MEN } from './level/format';
import type { LevelData } from './level/format';
import { BUILT_IN, findLevel, LevelStore } from './level/store';
import { Nav } from './combat/nav';
import { bodies } from './combat/take';
import { FixedStep } from './core/fixedStep';
import { TimeFlow } from './core/timeFlow';
import { angleDelta, clamp, damp, lerp, lerpAngle, smooth } from './core/math';
import { loadSettings, saveSettings } from './core/settings';
import { guessPreset, SteadyRate, usePreset, type Preset } from './core/graphics';
import { Input } from './input/input';
import { createFloorProbe, createWorld, TICK } from './physics/physics';
import { SOUNDSTAGE } from './world/soundstage';
import { buildColliders, buildProps } from './world/stageGeometry';
import { MOVEMENT } from './player/movementConfig';
import { PlayerController } from './player/playerController';
import { createFighter, THUG, CREW } from './player/characterMesh';
import { Fight, type Command, type FightEvent } from './combat/fight';
import { Fighter } from './combat/fighter';
import type { Foe } from './combat/foe';
import { touches } from './combat/touch';
import { COMBAT } from './combat/moves';
import { EXTRA_TRAIL, FightEffects } from './render/fightEffects';
import { FightSounds } from './audio/fightSounds';
import { Mixer } from './audio/mixer';
import { Soundtrack } from './audio/soundtrack';
import { hearing } from './audio/places';
import { FightHud, WeaponHud } from './ui/fightHud';
import { CrowdHud, type Mark } from './ui/crowdHud';
import { FlowHud } from './ui/flowHud';
import { FocusHud, type Spotmark } from './ui/focusHud';
import { FOCUS } from './combat/focus';
import { ROUNDS } from './combat/weapons';
import { WeaponMeshes } from './render/weaponMeshes';
import { Animator, type AnimatorInput } from './anim/animator';
import { ClipLibrary } from './anim/library';
import { CAMERA } from './camera/cameraConfig';
import { blendShots, CameraRig, titleShot, type Shot } from './camera/cameraRig';
import { Color, type Fog, type Material, Vector3 } from 'three/webgpu';
import { floating } from './render/air';
import { Hazards } from './render/hazards';
import { Stage3D } from './render/renderer';
import { Recorder } from './film/recorder';
import { FilmPlayer } from './film/player';
import type { P, Style } from './film/director';
import { FilmScore } from './audio/filmScore';
import { FilmHud } from './ui/filmHud';
import { GROUPS, RAPIER } from './physics/physics';
import { buildPropMeshes, buildStageMesh } from './render/stageMesh';
import type { PoseEditor } from './editor/poseEditor';
import { Hud } from './ui/hud';
import { Menu } from './ui/menu';
import { Credits } from './ui/credits';
import { DrillHud } from './ui/drillHud';
import { useCustom } from './input/bindings';
import { findEntry, type Entry } from './story/moveList';
import { Practice } from './story/practice';
import { wearing } from './story/jackets';
import { MAT, SAFEHOUSE, SAFEHOUSE_ID, stationAt } from './story/safehouse';
import { StoryHud, type StoryView } from './ui/storyHud';
import { chapterOf, closes, findScene, sceneAfter } from './story/chapters';
import { easeOf, HEAL, Progress } from './story/progress';
import { ScenePlay } from './story/scenePlay';
import { TuningPanel } from './ui/tuningPanel';

/** The most opponents on the stage at the same time. */
const MOST = 4;
type Mode = 'title' | 'playing' | 'paused' | 'editor' | 'film' | 'credits';
const INTRO_SECONDS = 1.1;

const safeStorage = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

export async function createGame(canvas: HTMLCanvasElement, ui: HTMLElement, onFatal: (message: string) => void, shared: LevelData | null = null) {
  const params = new URLSearchParams(location.search);
  const settings = loadSettings();
  useCustom(settings.controls);
  const store = new LevelStore(safeStorage());
  const progress = new Progress(safeStorage());
  // Without an address the story goes on where she stopped.
  const asked = params.get('stage'), scene = shared || asked !== null ? null : (findScene(params.get('scene')) ?? progress.next);
  const name = scene?.stage ?? asked ?? '';
  const home = !shared && name === SAFEHOUSE_ID;
  const level = shared ?? (home ? SAFEHOUSE : findLevel(name, store));
  const place = shared ? 'shared' : level || ['bar', 'sound'].includes(name) ? name : 'roofs';
  const training = place === 'sound';
  const built = level ? buildLevel(level) : training ? SOUNDSTAGE : place === 'bar' ? NOODLE_BAR : ROOFTOPS;
  const stage = home ? { ...built, groups: undefined, opponent: { at: [...MAT.partner] as [number, number, number], facing: 0 } } : scene?.men ? { ...built, groups: scene.men.map((men, i) => ({ men: [...men], post: built.posts?.[i] })) } : built;
  const view = new Stage3D(canvas, params.get('renderer') === 'webgl', stage.mood);
  await view.init(settings.graphics);
  if (!settings.chosen) {
    // The first visit: a look at the graphics card decides, until the player does.
    usePreset(settings.graphics, guessPreset(view.card, matchMedia('(pointer: coarse)').matches));
    view.setGraphics(settings.graphics);
  }
  view.onLost = () => {
    // WebGL2 is the safer choice after a WebGPU failure. If that fails too, say so.
    if (view.backend === 'WebGPU') {
      params.set('renderer', 'webgl');
      location.replace(`?${params}`);
    }
    else onFatal('The graphics card stopped responding. Reload the page to continue.');
  };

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
  const { rig: body, mesh: skin } = createFighter(wearing(progress.jacket, progress.won));
  /** Another jacket. Only the colours of her body change, so the bones stay. */
  const dress = (id: string) => {
    const { geometry } = createFighter(wearing(id, progress.won)).mesh;
    skin.geometry.dispose();
    skin.geometry = geometry;
  };
  const animator = new Animator(body, clips, createFloorProbe(world, player.collider));
  const mara = new Fighter('mara', player, animator, clips, COMBAT.playerHealth);

  const [tx, ty, tz] = stage.opponent.at;
  const thugSpawn = { x: tx, y: ty, z: tz, facing: (stage.opponent.facing * Math.PI) / 180 };
  // Bodies for everyone who can be on the stage at the same time. In a take each man then brings his own looks.
  const onTraining = [THUG, CREW.blade, CREW.runner, CREW.porter];
  const thugs = Array.from({ length: MOST }, (_, i) => {
    const b = new PlayerController(world, { ...MOVEMENT, runSpeed: 4.4, strafeSpeed: 1.9, acceleration: 24, turnRate: 12 }, thugSpawn);
    const { rig } = createFighter(training ? onTraining[i] : home ? CREW.runner : THUG);
    rig.root.visible = false;
    return new Fighter('thug', b, new Animator(rig, clips, createFloorProbe(world, b.collider)), clips, COMBAT.thugHealth);
  });
  world.step();
  const men = clamp(Number(params.get('men')) || 1, 1, MOST);
  // Built before anybody stands in the way.
  const nav = stage.maze ? new Nav(world, { x: stage.bounds.halfX, z: stage.bounds.halfZ }, Math.min(stage.bounds.height, 9) - 0.1) : undefined;
  const fight = new Fight(world, mara, thugs, undefined, {
    men,
    items: stage.items, rounds: home ? [] : ROUNDS, doors: stage.doors, posts: stage.posts, zips: stage.zips, pit: stage.pit, shuffle: Math.random,
    breakables: stage.breakables && new Breakables(world, stage),
    groups: stage.groups, nav, hot: stage.hot, exit: stage.exit, traps: stage.traps, ride: stage.ride, loads: stage.loads, ambush: stage.ambush, chase: stage.chase,
  });
  const { take, breakables } = fight;
  const weapons = new WeaponMeshes();
  let sounds: FightSounds;
  const bar = stage.shell === 'bar' ? buildBarSet() : stage.shell === 'roofs' ? buildRoofSet() : stage.shell === 'level' ? buildLevelSet(stage) : null;
  const wetNight = !!bar && (level ? level.rain && level.roof === 'open' : true);
  const room = stage.room ?? ROOM;
  if (bar) {
    view.scene.add(bar.group);
  }
  const fragile = breakables && new FragileMeshes(breakables.list, breakables.list.filter((f) => f.kind === 'table').length * 9);
  if (fragile) view.scene.add(fragile.group);
  const hazards = stage.traps?.length || stage.ride?.beams || stage.loads?.length ? new Hazards(stage) : null;
  if (hazards) view.scene.add(hazards.group);
  // Everyone in the take has his own body, so the ones before him stay where they fell.
  const crew = new Map(take ? Object.entries(bodies(stage.groups)).flatMap(([name, n]) => Array.from({ length: n }, (_, i) => [name, i] as const)).map(([name, copy]) => {
    const { rig } = createFighter(CREW[name as keyof typeof CREW]);
    rig.root.visible = false;
    view.scene.add(rig.root);
    const a = new Animator(rig, clips, createFloorProbe(world, player.collider));
    a.onStep = (_, speed) => sounds.step(speed * 0.4);
    return [`${name} ${copy}`, a] as const;
  }) : []);
  const recorder = new Recorder([body, ...(take ? [...crew.values()].map((a) => a.rig) : thugs.map((t) => t.animator.rig))], propMeshes);
  // What is seen and heard is written down on its way. Warnings are left out, a film does not need them.
  const effects = recorder.tape(new FightEffects(), ['hit', 'cut', 'volt', 'deflect', 'block', 'parry', 'shot', 'laser', 'gather', 'shatter', 'timber', 'crockery', 'scorch', 'scald', 'catch', 'clatter', 'trail', 'slash', 'shock', 'charge', 'dust', 'powder', 'cloud', 'sparks']);
  const mixer = new Mixer(), heard = hearing(place, level), soundtrack = new Soundtrack(mixer, fight, heard);
  sounds = recorder.tape(new FightSounds(mixer), ['place', 'breath', 'swing', 'hit', 'charge', 'leap', 'finish', 'crack', 'block', 'parry', 'slam', 'break', 'shot', 'slash', 'strike', 'deflect', 'stick', 'flick', 'snap', 'draw', 'fill', 'take', 'clatter', 'shatter', 'timber', 'crockery', 'scorch', 'scald', 'parkour', 'ride', 'step', 'screech', 'horn', 'whoosh', 'klaxon', 'creak', 'squall', 'thunder', 'trap', 'rustle', 'spray', 'knockWood', 'pane']);
  sounds.floor = heard.floor;
  bar?.onThunder?.((after) => sounds.thunder(after));
  view.scene.add(buildStageMesh(stage), body.root, ...(take ? [] : thugs.map((t) => t.animator.rig.root)), effects.group, weapons.group, ...propMeshes);

  effects.wet = wetNight;
  const speck = new Color(stage.mood?.key.color ?? 0xffe2bd).getHex();
  let floats: ReturnType<typeof floating> | null = null;
  const detail = () => {
    bar?.setQuality(view.mirror, view.particles);
    effects.particles = view.particles;
    if (floats) {
      view.scene.remove(floats);
      floats.geometry.dispose();
      (floats.material as Material).dispose();
    }
    floats = view.particles ? floating(view.particles, { hue: speck, embers: (stage.decor?.fires.length ?? 0) || stage.shell === 'bar' ? 0.16 : 0 }) : null;
    if (floats) view.scene.add(floats);
  };
  let known = -1;
  view.onDetail = () => {
    if (known !== view.particles) detail();
    else bar?.setQuality(view.mirror, view.particles);
    known = view.particles;
  };
  view.onDetail(view.mirror, view.particles);

  let pictured = false;
  /** Taken once, as soon as somebody wants to see it. */
  const photograph = () => {
    if (pictured || !(settings.graphics.surroundings || settings.graphics.reflections)) return;
    pictured = true;
    view.photograph({ x: spawn.x, y: spawn.y + 1.7, z: spawn.z }, [body.root, effects.group, weapons.group, ...[...crew.values()].map((a) => a.rig.root)]);
  };

  const input = new Input(canvas);
  const hud = new Hud(ui);
  const fightHud = new FightHud(ui, scene ? `scene-${scene.id}` : place === 'bar' ? '' : place);
  const storyHud = new StoryHud(ui);
  const story = scene && new ScenePlay(fight, scene);
  /** A lost take counts once, for the quiet help in the next one. */
  let counted = false;
  const setEase = () => {
    fight.ease = easeOf(settings.difficulty, scene ? progress.defeats[scene.id] ?? 0 : 0);
    if (scene) fight.heal = HEAL[settings.difficulty];
    fight.traits = progress.traits;
    fight.lenient = settings.parryHelp;
  };
  const focusHud = new FocusHud(ui, fightHud.corner);
  const crowdHud = new CrowdHud(ui, MOST);
  const weaponHud = new WeaponHud(ui);
  const flowHud = new FlowHud(ui);
  const tuning = new TuningPanel(ui);
  const filmHud = new FilmHud(ui);
  const photoHud = new PhotoHud(ui);
  const clock = new FixedStep(TICK);
  const credits = new Credits(ui), drillHud = new DrillHud(ui);

  /** Somebody to train with, on the stage and in the safehouse. */
  const practice = training || home ? new Practice(fight) : null;
  /** In the safehouse she is alone until she asks for him. */
  let onMat = !home;
  if (home) {
    fight.active = false;
    practice!.setPartner('still');
  }
  if (practice) {
    practice.onDone = (e) => soundtrack.ui?.[progress.practised(e.id) ? 'gain' : 'accept']();
    practice.onStep = (n) => soundtrack.ui?.tick(n - 1);
  }
  /** Everything chosen in the options that is not read each time it is needed. */
  const applySettings = () => {
    mixer.set({ master: settings.volume, effects: settings.effects, music: settings.music, ambience: settings.ambience });
    useCustom(settings.controls);
    ui.style.setProperty('--hud', String(settings.hudSize));
    ui.style.setProperty('--said', String(settings.captionSize));
    ui.classList.toggle('silent', !settings.captions);
    ui.classList.toggle('grounded', settings.captionGround);
    ui.classList.toggle('clear', settings.clearColours);
    effects.gleam = settings.flashes;
    effects.clearer = settings.clearColours;
    setEase();
  };

  let mode: Mode = 'title';
  let time = 0;
  let intro = 0;
  let introFrom: Shot | null = null;
  let walkToggle = false;
  let sprintLatch = false;
  let blockLatch = false;
  let focusLatch = 0;
  let jumpArmed = false;
  let fps = 60;
  const steady = new SteadyRate();
  let lastFrame = 0;
  let frames: number[] = [];

  const flow = new TimeFlow();
  let shaken: Fighter | null = null;
  let hum = 0;
  /** The train has just braked. */
  let jolted = 0;
  let drama = 0;
  const rateText = document.createElement('div');
  rateText.className = 'rate';
  ui.append(rateText);
  const bars = document.createElement('div');
  bars.className = 'letterbox';
  ui.prepend(bars);
  let quiet = 9;
  const command: Command = { x: 0, z: 0, sprint: false, walk: false, jumpHeld: false };
  const pose: AnimatorInput = { ...spawn, speed: 0, verticalSpeed: 0, turnSpeed: 0, grounded: true, state: 'idle', lookYaw: spawn.facing, lookPitch: 0 };
  const rig = new CameraRig(world, CAMERA, pose);
  animator.snap(pose);
  /** How each opponent is drawn. `fresh` is a new man, who has to be placed before he is first seen. */
  const cast = fight.foes.map((foe) => ({ foe, pose: { ...pose, ...thugSpawn, stance: 'brawl' } as AnimatorInput, fresh: true }));
  const stand = ({ foe: { fighter: f }, pose }: (typeof cast)[number]) => Object.assign(pose, { x: f.x, y: f.y, z: f.z, facing: f.body.facing, speed: 0, verticalSpeed: 0, turnSpeed: 0, action: null, hold: null, guard: false, lookYaw: f.body.facing });

  fight.onEntrance = (role, fighter) => {
    fighter.animator = crew.get(`${role.look} ${role.copy ?? 0}`)!;
    const c = cast.find((o) => o.foe.fighter === fighter)!;
    stand(c);
    c.fresh = true;
  };
  /** The man who came in last. */
  let newcomer: Fighter | null = null;
  /** Seconds the camera still looks toward the man who just came in. */
  let entered = 0;
  const knock = (x: number, z: number, power: number) => {
    recorder.cue(() => bar?.jolt(x, z, power));
    bar?.jolt(x, z, power);
  };
  const spill = (x: number, z: number) => {
    recorder.cue(() => bar?.spill(x, z));
    bar?.spill(x, z);
  };
  if (breakables) breakables.onCrack = (f, angle) => {
    const at = { x: f.at[0], y: f.at[1] + 1, z: f.at[2] };
    if (f.look === 'plaster') effects.dust(at, 0.6);
    else effects.crockery(at, angle, f.color);
    sounds.knockWood();
    rig.kick(0, 0.3, 0.8);
    fragile!.refresh();
  };
  if (breakables) breakables.onBreak = (f, angle) => {
    recorder.cue(() => {
      f.broken = true;
      if (f.kind === 'table') fragile!.splinter(f, angle);
      else if (f.kind === 'panel') fragile!.shatter(f, angle);
      fragile!.refresh();
    }, true);
    if (f.kind === 'table' || f.kind === 'panel') recorder.broke();
    const at = { x: f.at[0], y: f.at[1] + (f.kind === 'table' ? 0.6 : 0.1), z: f.at[2] };
    if (f.kind === 'table') {
      fragile!.splinter(f, angle);
      effects.timber(at, angle);
      sounds.timber();
      rig.kick(0, -1.2, 1.4);
      knock(at.x, at.z, 1.2);
    } else if (f.kind === 'panel') {
      at.y = f.at[1] + f.size![1] / 2;
      fragile!.shatter(f, angle);
      if (f.look === 'glass') {
        for (const y of [0.4, 1.1, 1.8]) effects.crockery({ ...at, y: f.at[1] + y }, angle, 0xcfe4e6);
        sounds.pane();
      } else {
        effects.timber(at, angle);
        if (f.look === 'plaster') effects.dust(at, 1.4);
        sounds.timber();
      }
      rig.kick(0, 0.6, 1.8);
      knock(at.x, at.z, 0.9);
    } else {
      effects.crockery(at, angle, f.color);
      if (f.kind === 'bottle') sounds.shatter();
      else sounds.crockery();
    }
    if (f.kind !== 'bottle' && f.kind !== 'jar' && f.kind !== 'panel') spill(at.x, at.z);
    fragile!.refresh();
  };

  const LIMBS = { handL: 'fingersL', handR: 'fingersR', footL: 'toeL', footR: 'toeR', elbowL: 'elbowL', elbowR: 'elbowR', kneeL: 'shinL', kneeR: 'shinR' } as const;
  const buzz = (strong: number, weak: number, ms: number) => settings.rumble && input.rumble(strong, weak, ms);
  const limb = (f: Fighter, name: BoneName) => () => f.animator.rig.joints[name].bone.getWorldPosition(new Vector3());
  /** The side a blow comes from decides how a cut runs across him. */
  const tilt = (clip: string, side: number) => (/Over|Chop|Up|Rise|Lunge/.test(clip) ? 1.3 : /Slash|Cut|Swing/.test(clip) ? -0.6 : 0.12) * (side < 0 ? -1 : 1);
  const muzzle = (f: Fighter) => (f.held ? weapons.muzzle(f.held) : limb(f, 'handR')());
  /** Turns the ear of the player toward a place in the world. */
  const hear = (at: { x: number; z: number } | null) => {
    if (!at) return sounds.place(0, 0);
    const dx = at.x - rig.position.x, dz = at.z - rig.position.z, d = Math.hypot(dx, dz);
    sounds.place(((dz * Math.sin(rig.yaw) - dx * Math.cos(rig.yaw)) / Math.max(d, 2)) * 1.1, Math.hypot(at.x - mara.x, at.z - mara.z));
  };
  fight.onEvent = (e: FightEvent) => {
    hear(e);
    soundtrack.on(e, !!fight.stunt.duet?.finisher);
    practice?.on(e);
    present(e);
    hear(null);
  };
  /** Everything you see, hear and feel when something happens in the fight. */
  const present = (e: FightEvent) => {
    const side = 'angle' in e ? -Math.cos(rig.yaw) * Math.sin(e.angle) + Math.sin(rig.yaw) * Math.cos(e.angle) : 0;
    quiet = 0;
    story?.on(e);
    recorder.note(e, mara, { name: fight.stunt.name, finisher: !!fight.stunt.duet?.finisher });

    if (e.type === 'hit') knock(e.x, e.z, clamp(e.move.damage / 22, 0.15, 0.9));
    else if (e.type === 'slam') knock(e.x, e.z, clamp(e.strength / 7, 0.2, 1));
    switch (e.type) {
      case 'enter':
        entered = 1.5;
        newcomer = e.who;
        sounds.leap();
        break;
      case 'warn': {
        if (e.move.effect === 'shoot' || e.move.effect === 'toss') {
          effects.warnShot(() => muzzle(e.who));
          sounds.aimed();
          break;
        }
        const at = e.move.armed && e.who.held ? () => muzzle(e.who) : limb(e.who, LIMBS[e.move.limb ?? 'handR']);
        effects.warn(at, !!e.move.unblockable, e.who.moment('hit') - e.who.time);
        sounds.warn(!!e.move.unblockable);
        break;
      }
      case 'swing':
        if (e.move.armed && e.who.melee?.sound === 'blade') sounds.slash(e.who.melee.style === 'katana' || !!e.move.heavy);
        else sounds.swing(!!e.move.heavy);
        if (e.who === mara && (e.move.heavy || Math.random() < 0.3)) sounds.breath(e.move.heavy ? 1 : 0.4);
        break;
      case 'saved':
        flow.slowMotion(0.9);
        effects.shock(e, 1);
        rig.kick(0, 0.4, 2.2);
        flowHud.say('One more take');
        break;
      case 'hit': {
        const power = clamp(e.move.damage / 18 + (e.counter ? 0.25 : 0), 0.2, 1);
        flow.hit(e.move.stop * (e.counter ? 1.35 : 1) + (e.ko ? 0.06 : 0), !!fight.stunt.name && !e.ko);
        shaken = e.who;
        const steel = e.move.armed ? e.by.melee : null;
        if (steel?.sound === 'blade') effects.cut(e, e.angle, power, tilt(e.move.clip, side));
        else effects.hit(e, e.angle, power);
        if (steel?.sound === 'shock') effects.volt(e, power);
        if (power > 0.6) effects.shock(e, power);
        const machine = fight.foes.find((o) => o.fighter === e.who)?.role?.look === 'machine';
        if (machine) {
          // Sheet metal and a loose wire, not flesh.
          if (steel?.sound !== 'shock' && (power > 0.5 || Math.random() < 0.4)) effects.volt(e, power * 0.6);
          sounds.strike('pan', power * 0.55);
        }
        if (steel) sounds.strike(steel.sound, power);
        else sounds.hit(power, e.move.height);
        const mine = e.who === mara ? 1.4 : 1;
        rig.kick(side * power * 2.3 * mine, (e.move.lift > 4 ? 2.2 : -1) * power * mine, power * 1.7);
        if (e.who === mara) buzz(0.9 * power, 0.5, 160);
        else buzz(0.45 * power, 0.35, 80);
        break;
      }
      case 'shot': {
        const { shot } = e.item.weapon;
        const mine = e.who === mara, from = muzzle(e.who);
        if (shot!.beam) {
          const end = e.reaches ? { x: from.x + Math.sin(e.who.gunYaw) * 40, y: from.y, z: from.z + Math.cos(e.who.gunYaw) * 40, wall: false } : e.ends[0];
          const foe = e.at ?? fight.thug;
          // It ends in him, not behind him.
          if (e.aimed) Object.assign(end, e.ends[0]);
          else if (e.reaches) Object.assign(end, { x: foe.x, y: foe.y + 1.2, z: foe.z });
          effects.laser(from, end, e.who.gunYaw, shot!.beam, shot!.charge ? e.power : 0.12, e.reaches);
        } else if (shot!.missile === 'flare') effects.scorch(from);
        else if (!shot!.bolt) effects.shot(from, e.ends, e.who.gunYaw, shot!.kick, e.reaches);
        sounds.shot(e.item.kind, mine ? 0 : mara.toward(e.who).distance, e.power);
        e.who.animator.holding.recoil(shot!.kick * e.power);
        rig.kick((Math.random() - 0.5) * shot!.kick * 0.9, shot!.kick * (mine ? 0.95 : 0.25), mine ? shot!.kick * (e.close ? 1.2 : 0.5) : 0);
        if (mine && e.reaches) {
          // A bullet that lands stops time for an instant too.
          flow.hit(shot!.pellets > 1 ? 0.07 : shot!.auto ? 0.012 : 0.035, !!shot!.auto || !!fight.stunt.name);
        }
        if (mine) buzz(clamp(0.25 * shot!.kick, 0.15, 0.8), 0.5, 40 + shot!.kick * 35);
        break;
      }
      case 'take':
        if (e.item.weapon.melee?.sound === 'blade') sounds.draw();
        else sounds.take(e.how === 'catch' || e.how === 'disarm');
        buzz(0.2, 0.5, 60);
        if (e.how === 'scoop') animator.land(4.5);
        if (e.how === 'catch') effects.catch(limb(mara, 'handR'));
        if (e.how === 'disarm') {
          flow.slowMotion(0.24);
          flow.hit(0.05);
          shaken = fight.thug;
          rig.kick(0.5, 0.2, 1.8);
          effects.catch(limb(mara, 'handR'));
        }
        break;
      case 'pop':
        // A little more time to see it and reach for it.
        flow.slowMotion(0.42);
        break;
      case 'leap':
        sounds.leap();
        effects.dust(e, 0.5 * e.strength);
        rig.kick(0, 0.5, -0.6);
        break;
      case 'beat': {
        const { beat } = e;
        if (beat.kind === 'release') {
          sounds.swing(true);
          if (e.finisher || e.ko) sounds.finish();
        }
        if (beat.at === 'elbowR' || beat.at === 'shinL') sounds.crack();
        // Only the last blow stops time. The ones before it flow into each other.
        flow.hit(beat.stop, beat.kind !== 'release');
        shaken = fight.thug;
        if (beat.slow) flow.slowMotion(beat.slow);
        break;
      }
      case 'toss':
        if (e.item.weapon.thrown.light) sounds.flick();
        else sounds.swing(true);
        break;
      case 'deflect':
        flow.hit(e.back ? 0.08 : 0.03);
        if (e.back) flow.slowMotion(0.22);
        effects.deflect(muzzle(e.who), e.angle, e.back);
        if (e.who.melee?.sound === 'pan') sounds.strike('pan', 0.4);
        else sounds.deflect(e.back);
        rig.kick(side * 0.5, 0.3, e.back ? 1.2 : 0.3);
        buzz(0.2, 0.7, 80);
        break;
      case 'stick':
        sounds.stick();
        effects.clatter(e);
        break;
      case 'snap':
        sounds.snap();
        effects.parry(e, 0);
        break;
      case 'dry':
        sounds.empty();
        break;
      case 'clatter':
        sounds.clatter(e.strength);
        effects.clatter(e);
        break;
      case 'shatter':
        sounds.shatter();
        effects.shatter(e);
        break;
      case 'spray':
        effects.powder(muzzle(e.who), e.angle, e.strength);
        sounds.spray();
        e.who.animator.holding.recoil(0.1);
        break;
      case 'cloud':
        effects.cloud(e, e.strength);
        sounds.scald();
        knock(e.x, e.z, 0.8);
        break;
      case 'burn':
        if (e.how === 'shock') effects.sparks(e);
        else if (e.how === 'saw') effects.parry(e, 0);
        else effects.scorch(e);
        sounds.scorch();
        flow.hit(0.05, !!fight.stunt.name);
        rig.kick(0, 0.8, 1.2);
        break;
      case 'spill':
        effects.scald(e, e.strength);
        sounds.scald();
        knock(e.x, e.z, 0.8);
        break;
      case 'load':
        if (e.strength === 0) {
          sounds.klaxon();
          flowHud.say('Watch the load', 1.3);
          recorder.cue(() => hazards!.warn(e.load));
          hazards!.warn(e.load);
        } else if (e.strength === 1) {
          recorder.cue(() => hazards!.release(e.load, e.side));
          hazards!.release(e.load, e.side);
          sounds.creak();
        } else {
          sounds.whoosh();
          knock(e.x, e.z, 1);
          const near = clamp(1.5 - Math.hypot(e.x - mara.x, e.z - mara.z) / 5, 0, 1);
          rig.kick(e.side * near, near * 0.8, near * 1.8);
          if (near > 0.3) buzz(0.6 * near, 0.3, 200);
        }
        break;
      case 'brake':
        if (fight.ride?.data.wind) sounds.squall(!!e.strength);
        else sounds.screech(!!e.strength);
        if (!e.strength) flowHud.say('Hold on', 1.1);
        else {
          rig.kick(e.side * 2.6, 1.4, 3.2);
          buzz(0.9, 0.6, 380);
          jolted = 1;
        }
        break;
      case 'beam':
        if (e.strength === 0) {
          sounds.horn();
          flowHud.say('Duck', 1.3);
          const { beam } = fight.ride!;
          recorder.cue(() => hazards!.send(beam!));
        } else if (e.strength > 0) {
          if (Math.abs(e.z - mara.z) < 4) sounds.whoosh();
        } else {
          rig.kick(0, -1, 2);
          buzz(0.5, 0.8, 160);
        }
        break;
      case 'trap': {
        const i = fight.traps.list.findIndex((t) => t.at[0] === e.x && t.at[2] === e.z);
        recorder.cue(() => hazards!.shut(i));
        hazards!.shut(i);
        sounds.trap();
        effects.clatter(e);
        rig.kick(0, -1.2, 1.6);
        break;
      }
      case 'rustle':
        sounds.rustle();
        break;
      case 'cornered':
        flow.slowMotion(0.3);
        break;
      case 'phase':
        flow.slowMotion(0.9);
        rig.kick(0, 0.4, 2.4);
        sounds.finish();
        break;
      case 'block':
        flow.hit(0.045);
        shaken = e.who;
        effects.block(e, e.angle);
        sounds.block();
        rig.kick(side * 0.5, -0.3);
        buzz(0.3, 0.2, 70);
        break;
      case 'parry':
        flow.hit(0.1);
        shaken = e.by;
        effects.parry(e, e.angle);
        sounds.parry();
        rig.kick(side * 0.9, 0.5, 1.6);
        buzz(0.2, 0.9, 110);
        break;
      case 'focus':
        sounds.focus(!!e.strength);
        break;
      case 'evade':
        flow.slowMotion(0.2);
        break;
      case 'break':
        sounds.break();
        effects.parry(e, 0);
        rig.kick(0, 0.7, 1.4);
        break;
      case 'slam':
        effects.dust(e, clamp(e.strength / 8, 0.2, 1));
        sounds.slam(e.strength);
        rig.kick(0, -clamp(e.strength * 0.13, 0.2, 1.1));
        buzz(clamp(e.strength / 12, 0.2, 0.7), 0.2, 120);
        break;
      case 'ko':
        flow.slowMotion(0.75);
        rig.kick(0, 0, 3);
        break;
    }
  };
  for (const f of [mara, ...thugs]) f.animator.onStep = (_, speed) => {
    hear(f === mara ? null : f);
    sounds.step(f === mara ? speed : speed * 0.4);
    hear(null);
  };

  fight.onLand = (speed, rolled) => {
    if (rolled) speed *= 0.45;
    animator.land(speed);
    rig.land(speed);
    sounds.step(speed);
    if (speed > 5) buzz(clamp((speed - 4) / 12, 0, 0.8), 0.25, 90);
  };

  /** What you hear and feel in every parkour move. */
  fight.parkour.onMove = (kind, at, links) => {
    sounds.parkour(kind);
    recorder.moved(kind, links);
    flowHud.link(links);
    if (kind === 'slide') effects.dust(at, 0.5);
    else if (kind === 'roll') {
      effects.dust(at, 0.6);
      rig.kick(0, -0.7);
    } else if (kind === 'walljump') rig.kick(0, 0.6, -0.5);
    buzz(0.25, 0.3, 60);
  };
  if (fight.falls) fight.falls.onFall = () => {
    flowHud.black();
    sounds.slam(8);
    buzz(0.8, 0.4, 200);
    placed = true;
  };
  /** She was put back on a roof, so camera and pose must not sweep across the gap. */
  let placed = false;

  /** Takes since the page was opened, for the slate. */
  let takes = 0;
  const restart = () => {
    story?.reset(takes === 0);
    counted = false;
    view.alarm = 0;
    setEase();
    if (home) fight.active = onMat;
    fight.reset();
    practice?.choose(practice.entry);
    soundtrack.intensity.reset();
    if (mode === 'playing') soundtrack.playPlace();
    blockLatch = sprintLatch = false;
    focusLatch = 0;
    recorder.clear();
    takes++;
    entered = 0;
    fragile?.reset();
    hazards?.reset();
    jolted = 0;
    bar?.spill();
    effects.clear();
    flow.clear();
    rig.scene = null;
    bars.classList.remove('on');
    quiet = 9;
    Object.assign(command, { x: 0, z: 0, light: false, heavy: false, dodge: false, parry: false, guard: false, shoot: false, shootHeld: false, focus: false, grab: false, heavyHeld: false });
    mara.cell = null;
    fightHud.reset();
    flowHud.reset();
    placed = false;
    props.forEach((b, i) => {
      b.setTranslation(propHome[i].p, false);
      b.setRotation(propHome[i].r, false);
      b.setLinvel({ x: 0, y: 0, z: 0 }, false);
      b.setAngvel({ x: 0, y: 0, z: 0 }, false);
      b.sleep();
      propPrevious[i] = propHome[i];
    });
    Object.assign(pose, spawn, { speed: 0, verticalSpeed: 0, turnSpeed: 0, lookYaw: spawn.facing, lookPitch: 0 });
    pose.action = pose.hold = null;
    pose.guard = false;
    if (home && onMat) {
      for (let i = 0; i < 2; i++) player.place(...MAT.mara, Math.PI);
      Object.assign(pose, { x: MAT.mara[0], y: MAT.mara[1], z: MAT.mara[2], facing: Math.PI, lookYaw: Math.PI });
    }
    rig.reset(pose);
    animator.snap(pose);
    newcomer = null;
    for (const c of cast) {
      if (!c.foe.present) continue;
      stand(c);
      c.fresh = false;
      c.foe.fighter.animator.snap(c.pose);
      c.foe.fighter.animator.update(0, c.pose);
    }
  };

  const play = () => {
    if (mode === 'playing') return;
    mixer.start();
    mixer.duck(1);
    if (mode === 'title') {
      introFrom = titleShot(pose, time, stage.titleSide);
      intro = 0;
      // The story teaches one thing at a time. All controls are on the pause screen.
      if (!scene && !home) hud.showHints();
    }
    mode = 'playing';
    if (!fightHud.over) soundtrack.playPlace();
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
    mixer.duck(0.45);
    menu.show('paused');
  };

  // ---- Photo mode
  let photo: PhotoCamera | null = null;
  const openPhoto = () => {
    if (mode !== 'paused' || photo) return;
    photo = new PhotoCamera({ position: { ...view.camera.position }, lookAt: { ...rig.lookAt }, fov: view.camera.fov }, { x: mara.x, y: mara.y + 1.2, z: mara.z }, probe);
    opened = time;
    menu.show('hidden');
    ui.classList.add('posing');
    photoHud.show();
    input.releaseAll();
    canvas.focus({ preventScroll: true });
    if (input.device === 'keyboard') void input.lock();
  };
  const closePhoto = () => {
    if (!photo) return;
    photo = null;
    view.focus = null;
    photoHud.hide();
    ui.classList.remove('posing');
    input.unlock();
    input.releaseAll();
    menu.show('paused');
  };
  let pictures = 0, opened = 0;
  /** True when this frame is to be kept. */
  const photoFrame = (dt: number) => {
    const p = photo!, held = (a: Parameters<typeof input.isHeld>[0]) => Number(input.isHeld(a)), pad = input.device === 'gamepad';
    const yaw = pad ? input.stickLook.x * dt * 2.4 : input.mouseLook.x * 0.0022 * settings.mouseSensitivity, pitch = pad ? -input.stickLook.y * dt * 2 : input.mouseLook.y * 0.0022 * settings.mouseSensitivity;
    p.update({ x: input.move.x, y: input.move.y, up: held('jump') - held('walk'), zoom: held('grab') - held('parry'), roll: 0, yaw, pitch: settings.invertY ? -pitch : pitch, fast: input.isHeld('sprint') }, Math.min(dt, 0.1));
    if (input.wasPressed('heavy')) p.soft = !p.soft;
    view.focus = p.soft ? p.distance : null;
    const busy = !!(input.move.x || input.move.y || yaw || pitch);
    photoHud.update(dt, busy, p.soft, input.device);
    return input.wasPressed('light');
  };

  // ---- The film
  let film: FilmPlayer | null = null;
  let score: FilmScore | null = null;
  let style: Style = 'take';
  /** Where the film was asked for, and what was broken then. */
  let back: { mode: Mode; broken: boolean[] } | null = null;
  const probe = (a: P, b: P) => {
    const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, length = Math.hypot(d.x, d.y, d.z) || 1;
    const hit = world.castRay(new RAPIER.Ray(a, d), 1 + 0.22 / length, true, undefined, GROUPS.cameraQuery);
    let free = hit ? hit.timeOfImpact - 0.22 / length : 1;
    // The doors of the bar are open to the ray, but there is nothing behind them.
    if (stage.shell === 'bar' || stage.room) for (const [from, d1, edge] of [[a.x, d.x, room.x], [a.z, d.z, room.z]]) if (Math.abs(from + d1 * free) > edge - 0.25 && Math.abs(from) < edge - 0.25) free = (Math.sign(d1) * (edge - 0.25) - from) / d1;
    return clamp(free, 0.05, 1);
  };
  const roll = () => {
    score?.stop();
    const { film: cut } = film!, to = mixer.bus('music');
    score = to && new FilmScore(mixer.context!, to, mixer.noise!, cut);
  };
  /** Shows the take again as a film. From the pause menu only the last stretch. */
  const openFilm = (rolling = false) => {
    if (film || (mode !== 'playing' && mode !== 'paused') || recorder.to - recorder.from < 1.5) return;
    back = { mode, broken: breakables?.list.map((f) => f.broken) ?? [] };
    const whole = fightHud.over;
    // Two seconds after the end are enough.
    const last = recorder.beats.findLast((b) => b.kind === 'ko' || b.kind === 'finish');
    const to = take?.won && whole && last ? Math.min(recorder.to, last.t + 2.6) : recorder.to;
    recorder.on = false;
    mode = 'film';
    mixer.start();
    mixer.duck(1);
    soundtrack.play(rolling ? (sceneAfter(scene!) ? 'credits' : 'ending') : null);
    menu.show('hidden');
    ui.classList.remove('playing');
    ui.classList.add('filming');
    input.releaseAll();
    effects.clear();
    film = new FilmPlayer(recorder, {
      props: propMeshes, weapons, probe,
      mend: () => {
        effects.clear();
        breakables?.list.forEach((f) => (f.broken = false));
        fragile?.reset();
        hazards?.reset();
        bar?.spill();
      },
    }, { from: whole ? recorder.from : Math.max(recorder.from, to - 75), to });
    film.open(rolling ? 'cuts' : style);
    if (!rolling) roll();
    filmHud.show(stage.name, `Take ${takes}`);
  };
  const closeFilm = () => {
    if (!film || !back) return;
    score?.stop();
    score = null;
    film.pose(recorder.to);
    film = null;
    effects.clear();
    weapons.clearFilm();
    fragile?.reset();
    breakables?.list.forEach((f, i) => (f.broken = back!.broken[i]));
    fragile?.refresh();
    view.focus = null;
    filmHud.hide();
    ui.classList.remove('filming');
    recorder.on = true;
    input.releaseAll();
    if (!fightHud.over) soundtrack.playPlace();
    const { mode: before } = back;
    back = null;
    if (before === 'paused') {
      mode = 'paused';
      input.unlock();
      mixer.duck(0.45);
      menu.show('paused');
    } else {
      mode = 'playing';
      ui.classList.add('playing');
      canvas.focus({ preventScroll: true });
    }
  };
  /** Bodies as the puddles and lanterns see them. */
  const ghosts = recorder.rigs.map(() => ({ x: 0, z: 0, speed: 0, facing: 0 }));
  const filmFrame = (dt: number) => {
    const f = film!, rolling = credits.on;
    if (rolling) {
      if (rollOn(dt)) return;
      // The film is shorter than the names, so it begins again.
      if (f.done) f.open('cuts');
    } else if (input.wasPressed('jump')) {
      f.playing = !f.playing;
      filmHud.wake();
    }
    if (!rolling && input.wasPressed('grab')) {
      style = style === 'take' ? 'cuts' : 'take';
      f.open(style, true);
      roll();
      filmHud.wake();
    }
    if (!rolling && (input.wasPressed('pause') || (f.done && f.playing))) return closeFilm();
    const passed = f.update(dt), cam = view.camera, { view: v } = f;
    hazards?.update(passed);
    recorder.rigs.forEach(({ root: { position: p, visible } }, i) => {
      const g = ghosts[i], x = visible ? p.x : 0, z = visible ? p.z : -500;
      if (passed > 0) {
        g.speed = Math.min(Math.hypot(x - g.x, z - g.z) / passed, 7);
        if (g.speed > 0.3) g.facing = Math.atan2(x - g.x, z - g.z);
        g.x = x;
        g.z = z;
      }
    });
    cam.position.set(v.position.x, v.position.y, v.position.z);
    cam.lookAt(v.lookAt.x, v.lookAt.y, v.lookAt.z);
    cam.rotateZ(f.roll);
    // The angle counts for the part between the black bars.
    cam.fov = (2 * Math.atan(Math.tan((v.fov * Math.PI) / 360) / FilmHud.open(canvas.clientWidth, canvas.clientHeight)) * 180) / Math.PI;
    cam.updateProjectionMatrix();
    view.follow(v.lookAt.x, v.lookAt.y, v.lookAt.z);
    view.focus = f.focus;
    view.drama = 0.3 + (1 - f.speed) * 0.45;
    bar?.update(passed, ghosts);
    fragile?.update(passed, room);
    effects.aimLine(null);
    effects.update(passed, cam);
    score?.update(f.at, f.speed, f.playing);
    filmHud.update(dt, { light: f.light, at: f.at, length: f.film.length, playing: f.playing, style, device: input.device });
    view.render();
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
    for (const t of thugs) t.animator.rig.root.visible = false;
    weapons.update(fight.guns.armoury.items, 1, () => false);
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

  const go = (change: Record<string, string>) => {
    const next = new URLSearchParams(location.search);
    for (const k of ['stage', 'scene', 'from', 'drill', 'men']) next.delete(k);
    for (const [k, v] of Object.entries(change)) next.set(k, v);
    leaving = true;
    location.assign(`${location.pathname}?${next}`);
  };
  /** On the way to another place nothing more is started here. */
  let leaving = false;
  /** From the end card of a scene that was won. */
  const goOn = () => {
    const next = sceneAfter(scene!);
    if (next && !closes(scene!)) go({ scene: next.id });
    else rollCredits(true);
  };

  // ---- The credits
  let rolled = 0, last = false;
  /** After the last scene her own film runs behind the names. From the menu it is the place itself. */
  const rollCredits = (ending: boolean) => {
    last = ending;
    rolled = 0;
    credits.show(progress, last && scene ? chapterOf(scene) : null, input.device);
    ui.classList.add('rolling');
    if (last) openFilm(true);
    if (mode !== 'film') {
      mode = 'credits';
      mixer.start();
      mixer.duck(1);
      soundtrack.play('credits');
      menu.show('hidden');
      ui.classList.remove('playing');
      input.releaseAll();
    }
    input.unlock();
  };
  const endCredits = () => {
    if (!credits.on) return;
    if (last) {
      progress.sawCredits();
      go({ stage: SAFEHOUSE_ID });
      return;
    }
    credits.hide();
    ui.classList.remove('rolling');
    mode = 'title';
    soundtrack.play(home ? 'home' : 'title');
    menu.show('title');
  };
  /** Moves the names on. True when they are over. */
  const rollOn = (dt: number) => {
    if (leaving) return true;
    rolled += dt;
    const skip = input.wasPressed('pause') || (input.wasPressed('light') && rolled > 0.5);
    if (!skip && credits.update(dt, input.isHeld('jump'))) return false;
    endCredits();
    return true;
  };

  // ---- The training mat
  /** Asked for in the list of moves, somewhere else. */
  let wish = findEntry(params.get('drill') ?? '');
  const practise = (entry: Entry | null) => {
    const came = !onMat;
    onMat = true;
    if (came || !fight.thug.standing || !mara.standing) {
      practice!.entry = entry;
      restart();
    }
    practice!.choose(entry);
    play();
  };
  const leaveMat = () => {
    onMat = false;
    practice!.entry = null;
    restart();
    play();
  };
  /** Where she stands in the safehouse, when the hand button would open something. */
  const station = () => {
    if (!home || mode !== 'playing' || mara.state !== 'free' || fight.guns.choice()) return null;
    const s = stationAt(mara.x, mara.z);
    return s && !(onMat && s.name === 'mat') ? s : null;
  };
  const enter = (s: NonNullable<ReturnType<typeof station>>) => {
    if (s.name === 'out' && !progress.complete) return go({ scene: progress.next.id });
    pause();
    menu.station(s.name === 'out' ? 'chapters' : s.name);
    soundtrack.ui?.accept();
  };
  const menu = new Menu(ui, settings, {
    slate: home ? { scene: null, chapter: 'Between the scenes', title: 'Safehouse', lead: 'An old prop workshop by the harbour. Everything in here has been broken on purpose at least once.' } : scene && {
      scene: scene.id, title: scene.title, lead: scene.lead,
      chapter: `Chapter ${chapterOf(scene).number}: ${chapterOf(scene).title}. Scene ${chapterOf(scene).scenes.indexOf(scene) + 1} of ${chapterOf(scene).scenes.length}`,
    },
    progress, practice, practise, leaveMat,
    onMat: () => (home ? onMat : null),
    practiseThere: (e) => go({ stage: SAFEHOUSE_ID, drill: e.id }),
    credits: () => rollCredits(false),
    leave: () => go({}),
    saveChanged: () => go({}),
    learned: setEase,
    wear: (id) => {
      progress.wear(id);
      dress(id);
    },
    device: () => input.device,
    listen: (d, done) => input.listen(d, done),
    sound: (cue) => {
      mixer.start();
      soundtrack.ui?.[cue]();
    },
    toScene: (id) => go({ scene: id }),
    start: () => {
      const entry = practice && wish;
      wish = null;
      if (entry?.drill) practise(entry);
      else play();
    },
    restart: () => {
      if (home) onMat = false;
      if (practice) practice.entry = null;
      restart();
      play();
    },
    film: () => openFilm(),
    photo: openPhoto,
    editor: () => void openEditor(),
    stage: (to) => go({ stage: to }),
    opponents: training ? men : null,
    setOpponents: (n) => {
      fight.men = n;
      const next = new URLSearchParams(location.search);
      next.set('men', String(n));
      history.replaceState(null, '', `?${next}`);
      restart();
    },
    place,
    levels: [...BUILT_IN].map(([id, l]) => [id, l.name] as const),
    mine: store.list().slice(0, 6).map((l) => [l.id, l.name] as const),
    levelEditor: () => location.assign(`?edit=${level && !shared ? place : 'start'}${params.get('renderer') ? `&renderer=${params.get('renderer')}` : ''}${shared ? location.hash : ''}`),
    fromEditor: params.get('from') === 'edit',
    settingsChanged: () => {
      saveSettings(settings);
      applySettings();
      hud.setDevice(input.device);
    },
    graphicsChanged: () => {
      saveSettings(settings);
      steady.reset();
      view.setShare(1);
      photograph();
      view.setGraphics(settings.graphics);
    },
    report: () => {
      const { width, height } = view.renderer.domElement;
      return { card: view.card, backend: view.backend, rate: fps, width, height };
    },
  });
  input.onDeviceChange = (d) => hud.setDevice(d);
  applySettings();
  hud.setDevice(input.device);
  // Browsers allow sound after the first press.
  for (const type of ['pointerdown', 'keydown'] as const) window.addEventListener(type, () => {
    if (mode !== 'title' || leaving) return;
    mixer.start();
    soundtrack.play(home ? 'home' : 'title');
  });

  // Escape releases the mouse in the browser before we see the key, so losing the lock is the pause.
  document.addEventListener('pointerlockchange', () => {
    if (input.locked || input.device !== 'keyboard' || tuning.open || credits.on || leaving) return;
    if (mode === 'film') closeFilm();
    else if (photo) {
      // The mouse that the pause let go of can be reported late.
      if (time - opened > 0.5) closePhoto();
    } else pause();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
    mixer.hush(document.hidden);
  });
  canvas.addEventListener('mousedown', () => {
    if (credits.on && rolled > 0.5) return endCredits();
    if ((mode === 'playing' || photo) && !input.locked) void input.lock();
  });
  window.addEventListener('resize', () => view.resize());
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Backquote' || e.repeat || mode === 'editor' || mode === 'film') return;
    void tuning.toggle();
    if (tuning.open) input.unlock();
    else if (mode === 'playing') void input.lock();
  });

  const readCommand = () => {
    // One key: down into a slide at speed, otherwise switch between walking and running.
    const fast = player.speed > 3.8 || fight.parkour.active || !player.grounded;
    if (input.wasPressed('walk')) {
      if (fast) command.slide = true;
      else walkToggle = !walkToggle;
    }
    const { x, y } = input.move;
    const amount = Math.hypot(x, y);
    const dodge = input.wasPressed('sprint') && fight.threatened && !fight.parkour.active;
    if (input.device === 'gamepad' && input.wasPressed('sprint') && !dodge && (player.speed > 6.6 || fight.parkour.kind === 'hang' || fight.parkour.kind === 'zip')) command.slide = true;
    // On a controller a tap of sprint keeps going until the stick is released.
    const latches = input.device === 'gamepad' || settings.toggleSprint;
    if (latches && input.wasPressed('sprint') && amount > 0.5 && !dodge) sprintLatch = !(settings.toggleSprint && sprintLatch);
    if (amount < 0.4 || !latches) sprintLatch = false;
    const sin = Math.sin(rig.yaw), cos = Math.cos(rig.yaw);
    command.x = sin * y - cos * x;
    command.z = cos * y + sin * x;
    command.sprint = input.isHeld('sprint') || sprintLatch;
    command.walk = walkToggle && !command.sprint;
    // The A press that chose "Start" must not also make her jump.
    if (!input.isHeld('jump')) jumpArmed = true;
    command.jumpHeld = input.isHeld('jump') && jumpArmed;
    if (settings.toggleBlock) {
      if (input.wasPressed('parry')) blockLatch = true;
      if (['light', 'heavy', 'grab', 'shoot', 'jump', 'sprint'].some((a) => input.wasPressed(a as 'light')) || (!fight.threatened && amount > 0.5)) blockLatch = false;
    }
    command.guard = settings.toggleBlock ? blockLatch : input.isHeld('parry');
    // A press waits here until a simulation tick has seen it, even during hit-stop.
    if (dodge) command.dodge = true;
    if (input.wasPressed('light')) command.light = true;
    if (input.wasPressed('heavy')) command.heavy = true;
    if (input.wasPressed('parry')) command.parry = true;
    if (input.wasPressed('shoot')) command.shoot = true;
    if (input.wasPressed('grab')) command.grab = true;
    command.shootHeld = input.isHeld('shoot');
    command.heavyHeld = input.isHeld('heavy');
    command.slideHeld = input.isHeld('walk') || (input.device === 'gamepad' && input.isHeld('sprint'));
    command.lookYaw = rig.yaw;
    command.lookPitch = rig.pitch;
    if (settings.toggleFocus) {
      if (input.wasPressed('focus')) focusLatch = focusLatch ? 0 : 0.3;
      // It ends by itself when nothing is left.
      else if (focusLatch && !fight.focus.on && (focusLatch -= 1 / 60) <= 0) focusLatch = 0;
    }
    command.focus = settings.toggleFocus ? focusLatch > 0 : input.isHeld('focus');
    command.eye = rig.position;
    if (input.wasPressed('jump') && jumpArmed) command.jump = true;
    if (input.wasPressed('recenter')) rig.recenter();
  };

  const tick = (dt: number) => {
    props.forEach((b, i) => (propPrevious[i] = { p: b.translation(), r: b.rotation() }));
    fight.tick(dt, command);
    story?.tick(dt);
    practice?.tick(dt);
    soundtrack.intensity.tick(dt);
    command.light = command.heavy = command.dodge = command.parry = command.shoot = command.grab = command.jump = command.slide = false;
    world.step();
    if (player.current.y < -5) restart();
  };

  /** Turns the simulated state of a fighter into what its animator needs. */
  const fill = (f: Fighter, foe: Fighter, out: AnimatorInput, alpha: number) => {
    const a = f.body.previous, b = f.body.current;
    out.x = lerp(a.x, b.x, alpha);
    out.y = lerp(a.y, b.y, alpha);
    out.z = lerp(a.z, b.z, alpha);
    out.facing = lerpAngle(a.facing, b.facing, alpha);
    out.speed = f.body.speed;
    out.verticalSpeed = f.body.velocity.y;
    out.turnSpeed = f.body.turnSpeed;
    const { push } = f.body, sin = Math.sin(out.facing), cos = Math.cos(out.facing);
    out.push = { x: cos * push.x - sin * push.z, z: sin * push.x + cos * push.z };
    out.paired = f.state === 'duet';
    const moves = f === mara && fight.parkour.active;
    out.owned = moves || f.flourish > 0;
    out.roll = moves ? fight.parkour.roll : 0;
    out.grounded = f.body.grounded && !moves;
    out.state = f.body.state;
    out.moveAngle = angleDelta(b.facing, Math.atan2(f.body.velocity.x, f.body.velocity.z));
    out.action = f.action ? { ...f.action, time: f.action.time + (alpha - 1) * TICK } : null;
    out.tilt = f.tilt;
    out.stance = f.stance;
    out.contacts = moves ? fight.parkour.contacts : fight.active ? touches(fight, f, foe) : undefined;
    out.charge = f.charge === null ? 0 : 0.35 + f.charge * 0.65;
    const w = f.held?.weapon;
    out.hold = f.held && w && f.held.join > 0.35
      ? { long: !!w.long, fore: w.fore ?? 0, gun: !!w.shot, low: w.melee?.style === 'katana' || w.melee?.style === 'staff' || w.melee?.style === 'bat', shield: w.melee?.style === 'shield', aiming: f.aiming > 0 && f.armedOrSpent, close: f.toward(foe).distance < COMBAT.pointBlank && foe.standing, yaw: angleDelta(out.facing, f.gunYaw), pitch: f.gunPitch }
      : null;
    out.guard = !out.owned && (f.intent.face !== undefined || f.acting);
    // In a fight both keep their eyes on each other.
    const to = f.toward(foe);
    out.lookYaw = f.intent.face !== undefined ? to.angle : f === mara ? rig.yaw : b.facing;
    out.lookPitch = f.intent.face !== undefined ? -0.12 : f === mara ? rig.pitch : 0;
  };

  const draw = (f: Fighter, input: AnimatorInput, alpha: number, dt: number) => {
    if (f.ragdoll) f.ragdoll.apply(alpha);
    else f.animator.update(dt, input);
    if (flow.grip > 0 && f === shaken) {
      // The body that was hit trembles while time stands still.
      const k = Math.min(flow.grip, 0.1) * 0.28;
      f.animator.rig.root.position.x += Math.sin(time * 190) * k;
      f.animator.rig.root.position.z += Math.cos(time * 170) * k;
    }
  };

  /** Finishers are filmed from the side with the most room, turning slowly around the pair. */
  const stageFinisher = (dt: number) => {
    const { stunt } = fight;
    const on = !!stunt.duet?.finisher;
    if (on) {
      const x = (mara.x + fight.thug.x) / 2, z = (mara.z + fight.thug.z) / 2, y = mara.y + 1.05;
      if (!rig.scene) rig.scene = { x, y, z, yaw: stunt.heading + rig.openSide(x, y, z, stunt.heading) * 1.25, distance: 2.75 };
      else Object.assign(rig.scene, { x, y, z, yaw: rig.scene.yaw + dt * 0.22 });
    } else rig.scene = null;
    bars.classList.toggle('on', on);
    rig.charge = mara.charge ?? 0;
    drama = damp(drama, on ? 1 : fight.focus.on ? 0.7 : 0, 0.08, dt);
    view.drama = drama;
    if (mara.charge !== null && flow.grip <= 0) {
      if ((hum -= dt) <= 0) {
        hum = 0.07;
        sounds.charge(mara.charge);
      }
      effects.charge(limb(mara, 'footR')(), player.facing, mara.charge);
      if (mara.charge < 1 && settings.rumble) buzz(0.08 + mara.charge * 0.2, 0.1, 30);
    }
  };

  /** Mara first, then everyone she can see, always in the same places. */
  const drawn = () => [mara, ...fight.foes.map((f) => f.fighter)];
  /** All bodies that belong in the picture, dead ones included. */
  const show = () => {
    const shown = new Set(fight.active ? fight.foes.filter((f) => f.present).map((f) => f.fighter.animator) : []);
    const lying = new Set(fight.remains.map((r) => r.rig));
    for (const a of [...crew.values(), ...(take ? [] : thugs.map((t) => t.animator))]) a.rig.root.visible = shown.has(a) || lying.has(a.rig);
  };

  const swept = new Vector3();
  /** Ribbons follow the striking fist or foot, only while it is fast. */
  const airTrails = (dt: number) => {
    if (dt < 1e-5) return;
    for (const [slot, f] of drawn().entries()) {
      let name: keyof typeof LIMBS | undefined, power = 0;
      if (f.state === 'attack' && f.move!.limb) {
        const from = f.time - f.moment('hit');
        name = f.move!.limb;
        if (from > -0.13 && from < 0.1) power = f.move!.heavy ? 1 : 0.6;
      } else if (f === mara && f.state === 'duet' && fight.stunt.duet) {
        const b = fight.stunt.duet.beats.find((x) => x.limb && Math.abs(fight.stunt.time - x.t + 0.03) < 0.12);
        name = b?.limb;
        power = b ? 1 : 0;
      }
      if (name && power > 0) effects.trail(slot, f.animator.rig.joints[LIMBS[name]].bone.getWorldPosition(swept), power);
    }
    if (mara.charge) effects.trail(EXTRA_TRAIL, animator.rig.joints.toeR.bone.getWorldPosition(swept), mara.charge);
  };

  const foot = new Vector3(), tip = new Vector3();
  /** Blades leave a sheet of light, only while they strike. Thrown stars draw a line. */
  const bladeTrails = (dt: number) => {
    if (dt < 1e-5) return;
    for (const [slot, f] of drawn().entries()) {
      const { melee, held } = f;
      if (!melee || !held) continue;
      let power = 0;
      if (f.state === 'attack' && f.move!.armed) {
        const from = f.time - f.moment('hit');
        if (from > -0.1 && from < 0.1) power = f.move!.heavy ? 1 : 0.75;
      } else if (f.state === 'duet' && fight.stunt.duet?.armed) {
        if (fight.stunt.duet.beats.some((b) => b.stop > 0.05 && Math.abs(fight.stunt.time - b.t) < 0.1)) power = 1;
      } else if (f.state === 'parry' && f.time < 0.1) power = 0.45;
      if (power) effects.slash(slot, weapons.along(held, melee.edge[0], foot), weapons.along(held, melee.edge[1], tip), power, melee.trail);
    }
    const star = fight.guns.armoury.items.find((i) => i.thrower && i.weapon.thrown.light);
    if (star) effects.trail(EXTRA_TRAIL, star.p, 0.8, true);
    if (mara.cell !== null && mara.held) {
      effects.gather(muzzle(mara), mara.held.weapon.shot!.beam!, mara.cell, dt);
      if ((hum -= dt) <= 0) {
        hum = 0.07;
        sounds.fill(mara.cell);
      }
    }
  };

  const walker = (f: Fighter) => ({ get x() { return f.x; }, get z() { return f.z; }, get speed() { return f.body.speed; }, get facing() { return f.body.facing; } });
  const walkers = [walker(mara), ...thugs.map(walker)];
  const point = new Vector3();
  /** What the grab button does. A weapon is only shouted about while it is a danger. */
  const offer = () => {
    const choice = fight.guns.choice();
    return choice && { ...choice, now: fight.thug.state === 'attack' || fight.thug.ranged };
  };

  const middle = { x: 0, y: 0, z: 0 };
  /** Extra distance the camera takes when several stand round her. */
  let spread = 0;
  /** What the camera keeps in the picture: the man she fights, drawn toward the others who are close. */
  const framing = () => {
    const { target, thug } = fight;
    const near = fight.foes.filter((f) => f.living && f.alert && mara.toward(f.fighter).distance < 7);
    spread = Math.min(0.42 * Math.max(0, near.length - 1), 1.1);
    if (entered > 0 && newcomer && !near.some((f) => f.fighter !== newcomer)) return newcomer.body.current;
    if (!fight.threatened && !(target.present && thug.limp && mara.toward(thug).distance < 4)) return null;
    // Whoever is about to strike pulls the view a little.
    let x = thug.x * 2.2, z = thug.z * 2.2, sum = 2.2;
    for (const f of near) {
      if (f === target) continue;
      const w = f.fighter.state === 'attack' ? 1 : 0.45;
      x += f.fighter.x * w;
      z += f.fighter.z * w;
      sum += w;
    }
    middle.x = x / sum;
    middle.y = thug.y;
    middle.z = z / sum;
    // Between two men on either side there is nothing to look at.
    return Math.hypot(middle.x - mara.x, middle.z - mara.z) < 0.7 ? thug.body.current : middle;
  };

  /** Bars and arrows for a group. One man alone has the big bar at the top. */
  const marks = (cam: typeof view.camera): (Mark | null)[] => {
    const men = fight.foes.filter((f) => f.living);
    const on = mode === 'playing' && fight.active && men.length > 1 && mara.state !== 'dead' && !fight.stunt.duet?.finisher;
    if (on) cam.updateMatrixWorld();
    return fight.foes.map((foe: Foe) => {
      const f = foe.fighter;
      if (!on || !foe.living || !foe.alert || mara.toward(f).distance > (fight.ambush && f.state !== 'attack' ? (fight.focus.on ? 12 : 6.5) : 16)) return null;
      point.set(f.x, f.y + (f.limp ? 0.7 : 2.02), f.z).project(cam);
      const { angle } = mara.toward(f), attacks = f.state === 'attack' && !f.struck;
      return {
        x: ((point.x + 1) / 2) * canvas.clientWidth, y: ((1 - point.y) / 2) * canvas.clientHeight,
        seen: point.z < 1 && Math.abs(point.x) < 1.02 && point.y > -1.1 && point.y < 1.4, bearing: angleDelta(angle, rig.yaw),
        health: f.health / f.maxHealth, balance: 1 - f.posture / COMBAT.posture, target: foe === fight.target,
        threat: attacks ? clamp(f.time / f.moment('hit'), 0, 1) : null, unblockable: attacks && (!!f.move!.unblockable || !!f.move!.effect),
      };
    });
  };
  /** Where she can aim on the man she looks at. */
  const aimMarks = (cam: typeof view.camera): Spotmark[] => {
    const { focus } = fight;
    if (!focus.on || !focus.aim) return [];
    cam.updateMatrixWorld();
    // Of two hands or two legs, the chosen one is the one she looks at.
    const all = focus.parts(focus.aim.foe).map((p) => ({ ...p, off: Math.hypot(p.x - focus.aim!.x, p.y - focus.aim!.y, p.z - focus.aim!.z) }));
    const nearest = all.reduce((a, b) => (b.off < a.off ? b : a));
    return all.map((p) => {
      point.set(p.x, p.y, p.z).project(cam);
      return { x: ((point.x + 1) / 2) * canvas.clientWidth, y: ((1 - point.y) / 2) * canvas.clientHeight, part: p.part, chosen: p === nearest };
    });
  };
  const boss = () => fight.foes.find((f) => f.present && f.role?.phases) ?? null;
  /** Where the arrow of the story stands: over its goal, or at the edge of the picture. */
  const wayMark = (cam: typeof view.camera): StoryView['way'] => {
    const to = mode === 'playing' && !fight.stunt.name && quiet > 1.2 ? story?.way : null;
    if (!to) return null;
    cam.updateMatrixWorld();
    point.set(...to).applyMatrix4(cam.matrixWorldInverse);
    const behind = point.z > 0, w = canvas.clientWidth, h = canvas.clientHeight, side = Math.atan2(point.x, -point.z);
    point.set(...to).project(cam);
    const x = ((point.x + 1) / 2) * w, y = ((1 - point.y) / 2) * h, metres = Math.hypot(to[0] - mara.x, to[2] - mara.z);
    if (!behind && x > 60 && x < w - 60 && y > 60 && y < h - 60) return { x, y, metres, edge: null };
    const kx = Math.sin(side), ky = -Math.cos(side), reach = Math.min((w / 2 - 60) / Math.max(Math.abs(kx), 1e-3), (h / 2 - 90) / Math.max(Math.abs(ky), 1e-3));
    return { x: w / 2 + kx * reach, y: h / 2 + ky * reach, metres, edge: (side * 180) / Math.PI };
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
    const calm = mode === 'title' || mode === 'paused' ? 0.1 : credits.on ? Math.min(0.9, 0.12 + rolled / 45) : null;
    if (!leaving) soundtrack.update(dt, calm, mode === 'playing' ? clock.timeScale / settings.gameSpeed : 1);
    if (mode === 'film') return filmFrame(dt);
    let snap = false;
    if (mode === 'credits') rollOn(dt);
    else if (mode === 'playing') {
      if (input.wasPressed('pause')) pause();
    } else {
      const command = photo ? null : input.menuCommand(dt);
      if (photo) {
        if (input.wasPressed('pause')) closePhoto();
        else snap = photoFrame(dt);
      } else if (input.wasPressed('pause') && mode === 'paused') play();
      else if (command) menu.command(command);
      if (input.device === 'gamepad' && !photo) menu.turn(Number(input.wasPressed('grab')) - Number(input.wasPressed('parry')));
    }

    let alpha = 1;
    let gameDt = dt;
    if (mode === 'playing') {
      rig.look({
        mouseX: input.mouseLook.x, mouseY: input.mouseLook.y, stickX: input.stickLook.x, stickY: input.stickLook.y,
        mouseSensitivity: settings.mouseSensitivity, stickSensitivity: settings.stickSensitivity,
        invertY: settings.invertY, usingStick: input.device === 'gamepad',
      }, dt);
      if (mara.state === 'dead' || fightHud.over) {
        if (fightHud.over && input.wasPressed('grab')) return openFilm();
        if (fightHud.over && (input.wasPressed('light') || input.wasPressed('jump') || input.wasPressed('heavy'))) {
          if (scene && take?.won && !input.wasPressed('heavy')) return goOn();
          restart();
        } else if (fightHud.over && scene && take?.won && !closes(scene) && input.wasPressed('shoot')) return go({ stage: SAFEHOUSE_ID });
      } else {
        const s = input.wasPressed('grab') ? station() : null;
        if (s) return enter(s);
        readCommand();
      }
      // Hit-stop, then slow motion that eases back to full speed.
      flow.pace = fight.focus.pace;
      clock.timeScale = flow.update(dt) * settings.gameSpeed;
      gameDt = Math.min(dt, 0.1) * clock.timeScale;
      recorder.now += gameDt;
      alpha = clock.advance(dt, tick);
      quiet = fight.threatened ? 0 : quiet + dt;
      entered -= dt;
      rig.focus = framing();
      rig.aiming = fight.focus.on;

      stageFinisher(dt);
      for (const c of cast) {
        const f = c.foe.fighter;
        if (!c.foe.present) continue;
        fill(f, mara, c.pose, alpha);
        if (c.fresh && !f.ragdoll) {
          c.fresh = false;
          f.animator.snap(c.pose);
        }
      }
      propMeshes.forEach((m, i) => {
        const p = props[i].translation(), r = props[i].rotation(), q = propPrevious[i];
        m.position.set(lerp(q.p.x, p.x, alpha), lerp(q.p.y, p.y, alpha), lerp(q.p.z, p.z, alpha));
        m.quaternion.set(q.r.x, q.r.y, q.r.z, q.r.w).slerp(m.quaternion.clone().set(r.x, r.y, r.z, r.w), alpha);
      });
    }
    // Time stands still on pause, but the title keeps breathing.
    if (mode !== 'paused') {
      // They are posed first, because her hands and feet aim for where they are now.
      if (fight.active) for (const c of cast) if (c.foe.present) draw(c.foe.fighter, c.pose, alpha, gameDt);
      if (mode === 'playing') for (const r of fight.remains) if (r.speed > 0.02) r.apply(alpha);
      if (mode === 'playing') fill(mara, fight.thug, pose, alpha);
      if (placed) {
        placed = false;
        animator.snap(pose);
        rig.reset(pose);
      }
      draw(mara, pose, alpha, gameDt);
      if (mode === 'playing') airTrails(gameDt);
      rig.lean = fight.parkour.roll;
      rig.low = fight.parkour.kind === 'slide';
      rig.far = fight.parkour.kind === 'slide' ? -1.1 : fight.parkour.kind === 'zip' ? -0.7 : spread;
      view.follow(pose.x, pose.y, pose.z);
      rig.update(pose, settings.fieldOfView, settings.cameraMotion, dt);
    }

    weapons.update(fight.guns.armoury.items, alpha, (f) => f === mara || fight.active);
    if (mode === 'playing') bladeTrails(gameDt);
    const { foe: { fighter: thug } } = cast.find(({ foe }) => foe.present && foe.fighter.state === 'attack' && foe.fighter.move!.effect === 'shoot') ?? cast[0];
    const aims = mode === 'playing' && fight.active && thug.held && thug.state === 'attack' && thug.move!.effect === 'shoot' && !thug.struck && thug.time > 0.16;
    if (aims) {
      const until = thug.moment('hit') - thug.time, d = Math.max(thug.toward(mara).distance, 1) + 0.6;
      const from = muzzle(thug);
      effects.aimLine(from, { x: thug.x + Math.sin(thug.gunYaw) * d, y: thug.y + 1.38 + Math.tan(thug.gunPitch) * d, z: thug.z + Math.cos(thug.gunYaw) * d }, 1 - clamp(until / 0.66, 0, 1), until < COMBAT.aimLock, thug.held!.weapon.shot?.beam ?? null);
    } else effects.aimLine(null);

    if (fight.ambush) {
      // In Focus she sees further into the fog.
      const fog = view.scene.fog as Fog;
      fog.far = damp(fog.far, stage.mood!.fog.far * (fight.focus.on ? 2.1 : 1), 0.18, dt);
    }
    show();
    if (mode === 'playing') recorder.sample(weapons.record(), recorder.body(fight.thug));
    let shot: Shot = rig;
    if (mode === 'title' || mode === 'credits') shot = titleShot(pose, time, stage.titleSide);
    else if (introFrom) {
      if (mode === 'playing') intro += dt / INTRO_SECONDS;
      shot = blendShots(introFrom, rig, pose, smooth(intro));
      if (intro >= 1) introFrom = null;
    }
    if (photo) shot = photo;
    const cam = view.camera;
    if (fight.ride) bar?.rock?.(fight.ride.lean * settings.cameraMotion);
    bar?.update(mode === 'playing' ? gameDt : mode === 'paused' ? 0 : dt, walkers);
    fragile?.update(mode === 'playing' ? gameDt : 0, room);
    if (hazards) {
      if (fight.ride?.data.beams) hazards.send(fight.ride.beam ?? -999);
      fight.traps.list.forEach((t, i) => hazards.shut(i, t.shut));
      hazards.update(mode === 'playing' ? gameDt : 0);
    }
    cam.position.set(shot.position.x, shot.position.y, shot.position.z);
    cam.lookAt(shot.lookAt.x, shot.lookAt.y, shot.lookAt.z);
    if (fight.ride && settings.cameraMotion > 0) {
      // The whole car leans, so the picture does.
      jolted = damp(jolted, 0, 0.16, gameDt);
      cam.rotateZ((fight.ride.lean * 0.011 + Math.sin(time * 41) * jolted * 0.012) * settings.cameraMotion);
      cam.position.y += (Math.sin(time * 23) * 0.0022 + Math.sin(time * 57) * jolted * 0.02) * settings.cameraMotion;
    }
    if (shot === rig) cam.rotateZ(rig.roll);
    else if (photo) cam.rotateZ(photo.roll);
    if (Math.abs(cam.fov - shot.fov) > 0.01) {
      cam.fov = shot.fov;
      cam.updateProjectionMatrix();
    }
    // Squeezed against a wall the camera would sit inside her head, so hide the body.
    body.root.visible = mode === 'title' || mode === 'credits' || !!introFrom || !!photo || rig.armLength > 0.62;

    // Sparks fly a little even while the bodies are frozen.
    effects.update(mode === 'playing' ? Math.max(gameDt, dt * 0.35) : 0, cam);
    const leader = boss();
    fightHud.update(dt, mode === 'playing', mara, fight.thug, fight.knockouts, fight.active && quiet < 4, input.device, take && { result: () => take.result(fight), since: take.since, won: take.won, count: [fight.knockouts, take.cast.length], boss: leader ? { fighter: leader.fighter, name: MEN[leader.role!.look] } : undefined, story: scene ? { next: closes(scene) ? null : sceneAfter(scene)!.title, ending: chapterOf(scene).ending, home: !closes(scene) } : undefined, onEnd: (won, result) => {
      if (!scene) return 0;
      progress.count({ takes: 1, knockouts: fight.knockouts, seconds: result.seconds });
      return won ? progress.finish(scene, { grade: result.grade, points: result.points }) : 0;
    } });
    if (mode === 'playing' && (mara.state === 'dead' || take?.won)) soundtrack.end(mara.state !== 'dead');
    drillHud.update(mode === 'playing' && !fightHud.over, practice, station(), input.device);
    if (scene && mara.state === 'dead' && !counted) {
      counted = true;
      progress.fail(scene);
    }
    const red = (boss()?.phase ?? 0) >= 2 && !take?.won ? 1 : 0;
    view.alarm = damp(view.alarm, red * (0.8 + Math.sin(time * 3.2) * 0.2), 0.25, dt);
    if (story) storyHud.update(dt, { playing: mode === 'playing' && !fightHud.over && !fight.stunt.duet?.finisher, caption: story.caption, lesson: story.lessons.current, done: story.lessons.done, goal: story.goal, device: input.device, way: wayMark(cam) });
    let target: { x: number; y: number; locked: boolean } | null = null;
    if (mode === 'playing' && mara.held && mara.state !== 'dead') {
      const { locked } = fight.guns;
      const { thug } = fight;
      if (locked) point.set(lerp(thug.body.previous.x, thug.x, alpha), thug.y + 1.2, lerp(thug.body.previous.z, thug.z, alpha));
      else point.set(mara.x + Math.sin(mara.gunYaw) * 14, mara.y + 1.38 + Math.tan(mara.gunPitch) * 14, mara.z + Math.cos(mara.gunYaw) * 14);
      cam.updateMatrixWorld();
      point.project(cam);
      if (point.z < 1) target = { x: ((point.x + 1) / 2) * canvas.clientWidth, y: ((1 - point.y) / 2) * canvas.clientHeight, locked };
    }
    focusHud.update(dt, { playing: mode === 'playing' && !fightHud.over, full: fight.focus.value / FOCUS.full, on: fight.focus.on, gain: fight.focus.last, marks: aimMarks(cam) });
    crowdHud.update(marks(cam), canvas.clientWidth, canvas.clientHeight);
    weaponHud.update(mode === 'playing' && !fightHud.over, mara, mode === 'playing' && !fight.focus.on ? (fight.finishable ? { kind: 'finish', item: null } : offer()) : null, fight.stunt.name || fight.focus.on ? null : target, input.device);
    flowHud.update(dt, mode === 'playing' && !fightHud.over, fight.parkour.links);
    if (mode === 'playing' && fight.parkour.kind) sounds.ride(fight.parkour.kind, player.speed, dt);
    hud.update(dt, mode === 'playing' && !fightHud.over, input.device === 'keyboard' && !input.locked && !tuning.open, mode === 'paused');
    const now = performance.now(), real = (now - lastFrame) / 1000;
    lastFrame = now;
    if (settings.graphics.steady && steady.update(real)) view.setShare(steady.share);
    frames.push(Math.min(real, 1) * 1000);
    if (frames.length >= 30) {
      fps = 1000 / (frames.reduce((s, f) => s + f, 0) / frames.length);
      rateText.textContent = settings.graphics.showRate ? `${Math.round(fps)}` : '';
      tuning.update({ fps, worstFrame: Math.max(...frames), state: `${player.state} / ${mara.state}`, speed: player.speed, height: player.current.y, backend: view.backend, animation: animator.describe() });
      frames = [];
    }
    view.render();
    if (snap) {
      soundtrack.ui?.tick(5);
      void savePicture(canvas, `one-take-${scene?.id ?? place}-${++pictures}`).then((ok) => photoHud.taken(ok));
    }
  };

  restart();
  // Place everything once before the first image.
  propMeshes.forEach((m, i) => {
    m.position.copy(props[i].translation());
    m.quaternion.copy(props[i].rotation());
  });

  // The place without its people is what metal and puddles mirror.
  photograph();

  /** Also used by the browser checks. */
  const setPreset = (p: Preset) => {
    usePreset(settings.graphics, p);
    photograph();
    view.setGraphics(settings.graphics);
  };

  return { setPreset, story, scene, progress, settings, soundtrack, recorder, getFilm: () => film, getPhoto: () => photo, openFilm, closeFilm, setStyle: (s: Style) => (style = s), take, breakables, view, player, animator, fight, effects, weapons, rig, input, frame, pose, clips, getMode: () => mode, getEditor: () => editor, restart, getFps: () => fps };
}

export type Game = Awaited<ReturnType<typeof createGame>>;
