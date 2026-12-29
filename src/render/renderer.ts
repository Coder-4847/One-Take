import * as THREE from 'three/webgpu';
import { pass, screenUV, vec2, vec3, vec4, float, smoothstep, mix, uniform, luminance, rand, time, max, mrt, output, rtt, velocity } from 'three/tsl';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { motionBlur } from 'three/addons/tsl/display/MotionBlur.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { cardName, type Graphics } from '../core/graphics';
import type { Mood } from '../world/stageTypes';
import { jitter, softShadow } from './softShadow';
import { bodyDetail } from './cloth';
import { surfaceDetail } from './surfaces';
import { LitAir } from './volumetric';

const STUDIO: Mood = {
  background: 0x14181c,
  fog: { color: 0x1c2329, near: 22, far: 78 },
  hemi: { sky: 0xa9bccb, ground: 0x86684c, intensity: 1.55 },
  key: { color: 0xffd29a, intensity: 4.1, from: [11, 21, 14], area: 27, depth: 62 },
  rim: { color: 0x8fc0f0, intensity: 2.5, from: [-14, 9, -16] },
  lamps: [],
  exposure: 1.05,
  shadows: [0.84, 0.99, 1.13],
  lights: [1.07, 1, 0.9],
  bloom: 0.3,
};

const SHADOW_SIZE = [0, 1024, 2048, 4096];
/** Size of mirrors, from none to the full picture. */
const MIRROR = [0, 0.35, 0.6, 1];

const NEAR_LAMPS = 7;

/** Owns the renderer, lights and the final image. WebGPU first, WebGL2 when it is missing. */
export class Stage3D {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.08, 170);
  readonly renderer: THREE.WebGPURenderer;
  private key: THREE.DirectionalLight | null = null;
  private pipeline: THREE.RenderPipeline | null = null;
  private readonly tension = uniform(0);
  private readonly smear = uniform(0);
  private readonly grain = uniform(0.5);
  private readonly shade = uniform(1);
  private air: LitAir | null = null;
  private readonly centre = new THREE.Vector3();
  private graphics: Graphics | null = null;
  private built = '';
  private share = 1;
  private lens = false;
  private readonly distance = uniform(3);
  private readonly depth = uniform(6);

  constructor(canvas: HTMLCanvasElement, forceWebGL: boolean, private mood: Mood = STUDIO) {
    this.renderer = new THREE.WebGPURenderer({ canvas, antialias: true, forceWebGL, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.light();
  }
  private lights: THREE.Object3D[] = [];
  private readonly pool: THREE.PointLight[] = [];

  /** Another light for the same place. */
  setMood(mood: Mood) {
    const same = JSON.stringify({ ...mood, lamps: 0 }) === JSON.stringify({ ...this.mood, lamps: 0 });
    this.mood = mood;
    if (same) return;
    this.scene.remove(...this.lights);
    for (const l of this.lights) if (l instanceof THREE.Light) l.dispose();
    this.pool.length = 0;
    this.light();
    if (this.key) this.createKeyLight();
    this.buildPipeline();
  }
  private light() {
    const { mood } = this;
    this.renderer.toneMappingExposure = mood.exposure;
    this.scene.background = new THREE.Color(mood.background);
    this.scene.fog = new THREE.Fog(mood.fog.color, mood.fog.near, mood.fog.far);
    const hemi = new THREE.HemisphereLight(mood.hemi.sky, mood.hemi.ground, mood.hemi.intensity);

    // Cool rim from behind, so the character separates from the dark walls.
    const rim = new THREE.DirectionalLight(mood.rim.color, mood.rim.intensity);
    rim.position.set(...mood.rim.from);
    this.lights = [hemi, rim, rim.target];
    this.scene.add(...this.lights);
    // Only the lamps around her are lit, so a long level costs no more than a small room.
    if (mood.roaming) for (let i = 0; i < NEAR_LAMPS; i++) {
      const lamp = new THREE.PointLight(0xffffff, 0, 10, 1.7);
      this.pool.push(lamp);
      this.lights.push(lamp);
      this.scene.add(lamp);
    }
    else for (const l of mood.lamps) {
      const lamp = new THREE.PointLight(l.color, l.intensity, l.distance, 1.7);
      lamp.position.set(...l.at);
      this.lights.push(lamp);
      this.scene.add(lamp);
    }
  }

  /** 1 turns the lamps red and takes the rest of the light away, for the end of a boss fight. */
  alarm = 0;
  private readonly red = new THREE.Color(0xff1f14);
  private readonly spot = new THREE.Vector3();
  /** Keeps light and shadow with her in a big place. */
  follow(x: number, y: number, z: number) {
    this.centre.set(x, y, z);
    if (!this.mood.roaming || !this.key) return;
    const ranked = this.mood.lamps.map((l) => ({ l, d: Math.hypot(l.at[0] - x, (l.at[1] - y) * 0.6, l.at[2] - z) })).sort((a, b) => a.d - b.d);
    // They fade out before they are swapped for a nearer one.
    const last = Math.min(ranked[NEAR_LAMPS]?.d ?? 40, 40);
    this.pool.forEach((lamp, i) => {
      lamp.visible = i < ranked.length;
      if (!lamp.visible) return;
      const { l, d } = ranked[i];
      lamp.position.set(...l.at);
      lamp.color.set(l.color).lerp(this.red, this.alarm * 0.85);
      lamp.distance = l.distance;
      lamp.intensity = l.intensity * Math.min(1, Math.max(0, (last - d) / 5));
    });
    this.key.intensity = this.mood.key.intensity * (1 - this.alarm * 0.62);
    const { from, area } = this.mood.key, grid = (area * 2) / this.key.shadow.mapSize.x * 8;
    this.spot.set(Math.round(x / grid) * grid, Math.round(y / grid) * grid, Math.round(z / grid) * grid);
    this.key.target.position.copy(this.spot);
    this.key.position.set(...from).add(this.spot);
  }

  /** Told how sharp mirrors should be, from 0 for none, and how much flies through the air. */
  onDetail?: (mirror: number, particles: Graphics['particles']) => void;

  /** Called when the graphics card drops us, for example after a driver restart. */
  onLost?: () => void;

  async init(graphics: Graphics) {
    await this.renderer.init();
    this.renderer.onDeviceLost = () => this.onLost?.();
    this.setGraphics(graphics);
  }

  get backend(): 'WebGPU' | 'WebGL2' {
    return (this.renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'WebGPU' : 'WebGL2';
  }

  /** The graphics card, as far as the browser tells. Empty when it does not. */
  get card() {
    return (this.known ??= this.askCard());
  }
  private known: string | null = null;
  private askCard() {
    const { gl, device } = this.renderer.backend as unknown as { gl?: WebGL2RenderingContext; device?: { adapterInfo?: { description?: string; vendor?: string; architecture?: string } } };
    if (device?.adapterInfo?.description) return cardName(device.adapterInfo.description);
    // WebGPU often names only the maker. A tiny WebGL picture knows the full name.
    const c = gl ?? document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' });
    if (!c) return device?.adapterInfo?.vendor ?? '';
    const info = c.getExtension('WEBGL_debug_renderer_info'), name = String(c.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : c.RENDERER));
    if (!gl) c.getExtension('WEBGL_lose_context')?.loseContext();
    return cardName(name);
  }

  /** Whether the finished picture goes through the film stages at all. */
  private get staged() {
    const g = this.graphics;
    return !!g && (g.bloom || g.occlusion > 0 || g.volume > 0 || g.motionBlur > 0 || g.smoothing === 'full');
  }

  setGraphics(g: Graphics) {
    const before = this.graphics;
    this.graphics = { ...g };
    this.smear.value = g.motionBlur;
    this.grain.value = g.grain;
    surfaceDetail(g.surfaces);
    bodyDetail(g.skin);
    this.scene.environment = g.surroundings ? this.surroundings : null;
    this.light0();
    if (before?.shadows !== g.shadows || !this.key) this.createKeyLight();
    const key = JSON.stringify([g.smoothing, g.occlusion, g.volume, g.motionBlur > 0, g.bloom, g.shadows]);
    if (key !== this.built || !this.pipeline) {
      this.built = key;
      this.buildPipeline();
    }
    this.mirror = MIRROR[g.reflections];
    this.particles = g.particles;
    this.onDetail?.(this.mirror, this.particles);
    this.resize();
  }
  mirror = 0;
  particles: Graphics['particles'] = 1;

  /** For `steady`: how much of the chosen picture size is drawn. */
  setShare(share: number) {
    this.share = share;
    this.resize();
  }

  // ---- The light of the surroundings

  private surroundings: THREE.Texture | null = null;
  private capture: { target: THREE.CubeRenderTarget; camera: THREE.CubeCamera } | null = null;
  /**
   * Photographs the place in all directions, with its true brightness, from the middle of it. Metal, glass, skin and
   * wet ground then mirror this place and not a made-up one. `hide` is what should not be in it.
   */
  photograph(at: THREE.Vector3Like, hide: readonly THREE.Object3D[] = []) {
    this.capture ??= (() => {
      const target = new THREE.CubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
      return { target, camera: new THREE.CubeCamera(0.2, 160, target) };
    })();
    const { target, camera } = this.capture, seen = hide.map((o) => o.visible), tone = this.renderer.toneMapping;
    hide.forEach((o) => (o.visible = false));
    this.scene.environment = null;
    this.follow(at.x, at.y, at.z);
    camera.position.copy(at);
    camera.updateMatrixWorld();
    this.renderer.toneMapping = THREE.NoToneMapping;
    camera.update(this.renderer as unknown as THREE.WebGPURenderer, this.scene);
    this.renderer.toneMapping = tone;
    hide.forEach((o, i) => (o.visible = seen[i]));
    this.surroundings = target.texture;
    this.scene.environmentIntensity = this.mood.surroundings ?? 1;
    if (this.graphics?.surroundings) this.scene.environment = this.surroundings;
    this.light0();
  }
  /** The even light from above stands in for the surroundings, so there is less of it when they are used. */
  private light0() {
    const hemi = this.lights.find((l) => l instanceof THREE.HemisphereLight) as THREE.HemisphereLight | undefined;
    if (hemi) hemi.intensity = this.mood.hemi.intensity * (this.scene.environment ? 0.72 : 1);
  }

  /**
   * Resizing a live shadow map leaves its destroyed texture bound in materials, on both backends
   * (three r188). A new light makes them rebuild cleanly.
   */
  private createKeyLight() {
    const level = this.graphics?.shadows ?? 2, shadowSize = SHADOW_SIZE[level];
    if (this.key) {
      this.scene.remove(this.key, this.key.target);
      this.key.dispose();
    }
    const key = (this.key = new THREE.DirectionalLight(this.mood.key.color, this.mood.key.intensity));
    key.position.set(...this.mood.key.from);
    const { area, depth } = this.mood.key;
    key.castShadow = level > 0;
    if (level > 0) key.shadow.mapSize.set(shadowSize, shadowSize);
    if (level > 1) (key.shadow as unknown as { filterNode: unknown }).filterNode = softShadow(this.mood.key, level as 2 | 3);
    key.shadow.radius = 1.6;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.03;
    Object.assign(key.shadow.camera, { left: -area, right: area, top: area * 0.78, bottom: -area * 0.78, near: 1, far: depth });
    this.scene.add(key, key.target);
  }

  resize() {
    const w = Math.max(window.innerWidth, 1), h = Math.max(window.innerHeight, 1), g = this.graphics;
    // A window on a sharp screen has more points than anyone can draw nicely. 1 means about 1440 lines of them.
    const sharp = Math.min(window.devicePixelRatio, Math.max(1, 1440 / h)), size = (g?.scale ?? 1) * this.share * Math.min(sharp, g && g.scale < 1 ? 1 : 1.5);
    // Never more than 8K wide, whatever is asked for.
    this.renderer.setPixelRatio(Math.min(size, 7680 / w, window.devicePixelRatio * 2));
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private last = 0;
  render() {
    // The shutter stays open for a fixed time, so blur does not depend on the frame rate.
    const now = performance.now(), passed = Math.min(Math.max(now - this.last, 4), 1000);
    this.last = now;
    this.smear.value = ((this.graphics?.motionBlur ?? 0) * 12) / passed;
    jitter.value = this.graphics?.smoothing === 'full' ? (jitter.value + 1) % 32 : 0;
    this.air?.update(this.centre);
    if (this.pipeline && this.staged) this.pipeline.render();
    else this.renderer.render(this.scene, this.camera);
  }

  /** 0 to 1: darker edges, less colour and more contrast, for finishers and heavy moments. */
  set drama(value: number) {
    this.tension.value = value;
  }

  /** A film lens: what is not at the distance of the subject goes soft. Null takes it off. */
  set focus(distance: number | null) {
    if (distance !== null) {
      this.distance.value = distance;
      // Long shots are sharp nearly all the way, close ones only on the people.
      this.depth.value = 2.6 + distance * 1.5;
    }
    if ((distance !== null) === this.lens) return;
    this.lens = distance !== null;
    this.buildPipeline();
  }

  private buildPipeline() {
    this.pipeline?.dispose();
    this.air?.dispose();
    this.air = null;
    const g = this.graphics;
    if (!g || !this.key) return;
    const moving = g.smoothing === 'full' || g.motionBlur > 0;
    // Smoothing over frames replaces smoothing of edges, and saves its cost.
    const scenePass = pass(this.scene, this.camera, { samples: g.smoothing === 'edges' ? 4 : 0 });
    if (moving) scenePass.setMRT(mrt({ output, velocity }));
    const color = scenePass.getTextureNode('output'), depth = scenePass.getTextureNode('depth');
    let lit = color.rgb;
    if (g.occlusion) {
      // Corners, folds and feet on the floor go darker. Half size is enough for something this soft.
      const shade = ao(depth, null as never, this.camera);
      shade.resolutionScale = g.occlusion === 2 ? 1 : 0.5;
      shade.radius.value = 0.5;
      shade.scale.value = 1.35;
      if (g.occlusion === 2) shade.samples.value = 24;
      if (g.smoothing === 'full') shade.useTemporalFiltering = true;
      const open = shade.getTextureNode().sample(screenUV).r;
      // Bright things such as lamps are not shaded, and shade in warm places is warm.
      const depthOf = mix(open, float(1), smoothstep(float(0.7), float(1.6), luminance(lit)));
      lit = lit.mul(mix(vec3(0.09, 0.055, 0.05), vec3(1), depthOf).mul(this.shade).add(this.shade.oneMinus()));
    }
    if (g.volume && this.key.castShadow) {
      this.air = new LitAir(depth as never, this.camera, this.key, this.mood, g.volume);
      lit = lit.add(this.air.node.sample(screenUV).rgb);
    }
    if (g.smoothing === 'full') lit = traa(rtt(vec4(lit, 1)), depth, scenePass.getTextureNode('velocity'), this.camera).rgb as typeof lit;
    if (this.lens) lit = vec4(dof(vec4(lit, 1), scenePass.getViewZNode(), this.distance, this.depth, float(2.2)) as unknown as typeof color).rgb;
    if (g.motionBlur > 0) {
      // Half a frame of a film camera's open shutter, and never a long smear.
      const v = scenePass.getTextureNode('velocity').xy.mul(vec2(0.5, -0.5)).mul(this.smear), far = v.length();
      lit = motionBlur(rtt(vec4(lit, 1)), v.mul(far.min(0.03).div(far.max(0.00001))) as never, 9 as never).rgb as typeof lit;
    }
    let image = lit;
    if (g.bloom) {
      const whole = rtt(vec4(lit, 1));
      image = whole.rgb.add(bloom(whole, this.mood.bloom, 0.62, 1.0).rgb) as typeof lit;
    }

    // Film grade: cool shadows, warm lights, a little more contrast around the middle.
    const light = luminance(image);
    const shadows = smoothstep(float(0.35), float(0), light), lights = smoothstep(float(0.25), float(1.1), light);
    image = image.mul(mix(vec3(1), vec3(...this.mood.shadows), shadows)).mul(mix(vec3(1), vec3(...this.mood.lights), lights));
    const contrast = this.tension.mul(0.12).add(1.08);
    image = max(image, vec3(0.0001)).div(0.18).pow(vec3(contrast)).mul(0.18);
    image = mix(vec3(luminance(image)), image, float(1.1).sub(this.tension.mul(0.35)));

    const edge = smoothstep(float(0.35), float(0.95), screenUV.sub(0.5).mul(vec2(1.15, 1)).length().add(this.tension.mul(0.12)));
    image = image.mul(mix(float(1), float(0.55).sub(this.tension.mul(0.25)), edge));
    const grain = rand(screenUV.add(time.fract())).sub(0.5);
    image = image.mul(grain.mul(this.grain.mul(0.14)).add(1));
    this.pipeline = new THREE.RenderPipeline(this.renderer);
    this.pipeline.outputNode = vec4(image, 1);
  }
}
