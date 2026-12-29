import * as THREE from 'three/webgpu';
import { pass, screenUV, vec2, vec3, vec4, float, smoothstep, mix, uniform, luminance, rand, time, max } from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import type { Quality } from '../core/settings';
import type { Mood } from '../world/stageTypes';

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

const PRESETS: Record<Quality, { pixelRatio: number; shadow: number; post: boolean; ao: boolean; mirror: number }> = {
  low: { pixelRatio: 0.75, shadow: 1024, post: false, ao: false, mirror: 0 },
  medium: { pixelRatio: 1, shadow: 2048, post: true, ao: false, mirror: 0.35 },
  high: { pixelRatio: 1.5, shadow: 4096, post: true, ao: true, mirror: 0.6 },
};

const NEAR_LAMPS = 7;

/** Owns the renderer, lights and the final image. WebGPU first, WebGL2 when it is missing. */
export class Stage3D {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.08, 170);
  readonly renderer: THREE.WebGPURenderer;
  private key: THREE.DirectionalLight | null = null;
  private pipeline: THREE.RenderPipeline | null = null;
  private readonly tension = uniform(0);
  private occlusion = false;
  private lens = false;
  private readonly distance = uniform(3);
  private readonly depth = uniform(6);
  private post = true;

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
    if (this.key) this.createKeyLight(this.key.shadow.mapSize.x);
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

  private readonly spot = new THREE.Vector3();
  /** Keeps light and shadow with her in a big place. */
  follow(x: number, y: number, z: number) {
    if (!this.mood.roaming || !this.key) return;
    const ranked = this.mood.lamps.map((l) => ({ l, d: Math.hypot(l.at[0] - x, (l.at[1] - y) * 0.6, l.at[2] - z) })).sort((a, b) => a.d - b.d);
    // They fade out before they are swapped for a nearer one.
    const last = Math.min(ranked[NEAR_LAMPS]?.d ?? 40, 40);
    this.pool.forEach((lamp, i) => {
      lamp.visible = i < ranked.length;
      if (!lamp.visible) return;
      const { l, d } = ranked[i];
      lamp.position.set(...l.at);
      lamp.color.set(l.color);
      lamp.distance = l.distance;
      lamp.intensity = l.intensity * Math.min(1, Math.max(0, (last - d) / 5));
    });
    const { from, area } = this.mood.key, grid = (area * 2) / this.key.shadow.mapSize.x * 8;
    this.spot.set(Math.round(x / grid) * grid, Math.round(y / grid) * grid, Math.round(z / grid) * grid);
    this.key.target.position.copy(this.spot);
    this.key.position.set(...from).add(this.spot);
  }

  /** Told how sharp mirrors should be, from 0 for none. */
  onMirror?: (scale: number) => void;

  /** Called when the graphics card drops us, for example after a driver restart. */
  onLost?: () => void;

  async init(quality: Quality) {
    await this.renderer.init();
    this.renderer.onDeviceLost = () => this.onLost?.();
    this.setQuality(quality);
    if (!this.pipeline) this.buildPipeline();
  }

  get backend(): 'WebGPU' | 'WebGL2' {
    return (this.renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'WebGPU' : 'WebGL2';
  }

  setQuality(quality: Quality) {
    const p = PRESETS[quality];
    this.post = p.post;
    if (!this.pipeline || this.occlusion !== p.ao) {
      this.occlusion = p.ao;
      this.buildPipeline();
    }
    this.renderer.setPixelRatio(quality === 'low' ? p.pixelRatio : Math.min(window.devicePixelRatio, p.pixelRatio));
    if (this.key?.shadow.mapSize.x !== p.shadow) this.createKeyLight(p.shadow);
    this.onMirror?.(p.mirror);
    this.mirror = p.mirror;
    this.resize();
  }
  mirror = 0;

  /**
   * Resizing a live shadow map leaves its destroyed texture bound in materials, on both backends
   * (three r188). A new light makes them rebuild cleanly.
   */
  private createKeyLight(shadowSize: number) {
    if (this.key) {
      this.scene.remove(this.key, this.key.target);
      this.key.dispose();
    }
    const key = (this.key = new THREE.DirectionalLight(this.mood.key.color, this.mood.key.intensity));
    key.position.set(...this.mood.key.from);
    const { area, depth } = this.mood.key;
    key.castShadow = true;
    key.shadow.mapSize.set(shadowSize, shadowSize);
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.03;
    Object.assign(key.shadow.camera, { left: -area, right: area, top: area * 0.78, bottom: -area * 0.78, near: 1, far: depth });
    this.scene.add(key, key.target);
  }

  resize() {
    const w = Math.max(window.innerWidth, 1), h = Math.max(window.innerHeight, 1);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render() {
    if (this.post && this.pipeline) this.pipeline.render();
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
    const scenePass = pass(this.scene, this.camera);
    const color = scenePass.getTextureNode('output');
    let lit = color.rgb;
    if (this.occlusion) {
      // Corners, folds and feet on the floor go darker. Half size is enough for something this soft.
      const shade = ao(scenePass.getTextureNode('depth'), null as never, this.camera);
      shade.resolutionScale = 0.5;
      shade.radius.value = 0.42;
      shade.scale.value = 1.25;
      const open = shade.getTextureNode().sample(screenUV).r;
      // Bright things such as lamps are not shaded.
      lit = lit.mul(mix(open, float(1), smoothstep(float(0.7), float(1.6), luminance(lit))));
    }
    if (this.lens) lit = vec4(dof(vec4(lit, 1), scenePass.getViewZNode(), this.distance, this.depth, float(2.2)) as unknown as typeof color).rgb;
    const glow = bloom(color, this.mood.bloom, 0.6, 1.0);
    let image = lit.add(glow.rgb);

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
    image = image.mul(grain.mul(0.07).add(1));
    this.pipeline = new THREE.RenderPipeline(this.renderer);
    this.pipeline.outputNode = vec4(image, 1);
  }
}
