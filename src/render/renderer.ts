import * as THREE from 'three/webgpu';
import { pass, screenUV, vec2, vec3, vec4, float, smoothstep, mix, uniform, luminance, rand, time, max } from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import type { Quality } from '../core/settings';

const PRESETS: Record<Quality, { pixelRatio: number; shadow: number; post: boolean; ao: boolean }> = {
  low: { pixelRatio: 0.75, shadow: 1024, post: false, ao: false },
  medium: { pixelRatio: 1, shadow: 2048, post: true, ao: false },
  high: { pixelRatio: 1.5, shadow: 4096, post: true, ao: true },
};

/** Owns the renderer, lights and the final image. WebGPU first, WebGL2 when it is missing. */
export class Stage3D {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.08, 120);
  readonly renderer: THREE.WebGPURenderer;
  private key: THREE.DirectionalLight | null = null;
  private pipeline: THREE.RenderPipeline | null = null;
  private readonly tension = uniform(0);
  private occlusion = false;
  private post = true;

  constructor(canvas: HTMLCanvasElement, forceWebGL: boolean) {
    this.renderer = new THREE.WebGPURenderer({ canvas, antialias: true, forceWebGL, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene.background = new THREE.Color(0x14181c);
    this.scene.fog = new THREE.Fog(0x1c2329, 22, 78);
    this.scene.add(new THREE.HemisphereLight(0xa9bccb, 0x86684c, 1.55));

    // Cool rim from behind, so the character separates from the dark walls.
    const rim = new THREE.DirectionalLight(0x8fc0f0, 2.5);
    rim.position.set(-14, 9, -16);
    this.scene.add(rim, rim.target);
  }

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
    this.resize();
  }

  /**
   * Resizing a live shadow map leaves its destroyed texture bound in materials, on both backends
   * (three r188). A new light makes them rebuild cleanly.
   */
  private createKeyLight(shadowSize: number) {
    if (this.key) {
      this.scene.remove(this.key, this.key.target);
      this.key.dispose();
    }
    const key = (this.key = new THREE.DirectionalLight(0xffd29a, 4.1));
    key.position.set(11, 21, 14);
    key.castShadow = true;
    key.shadow.mapSize.set(shadowSize, shadowSize);
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.03;
    Object.assign(key.shadow.camera, { left: -27, right: 27, top: 21, bottom: -21, near: 1, far: 62 });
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
    const glow = bloom(color, 0.3, 0.6, 1.0);
    let image = lit.add(glow.rgb);

    // Film grade: cool shadows, warm lights, a little more contrast around the middle.
    const light = luminance(image);
    const shadows = smoothstep(float(0.35), float(0), light), lights = smoothstep(float(0.25), float(1.1), light);
    image = image.mul(mix(vec3(1), vec3(0.84, 0.99, 1.13), shadows)).mul(mix(vec3(1), vec3(1.07, 1.0, 0.9), lights));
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
