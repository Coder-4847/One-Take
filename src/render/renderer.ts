import * as THREE from 'three/webgpu';
import { pass, screenUV, vec2, vec4, float, smoothstep, mix } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import type { Quality } from '../core/settings';

const PRESETS: Record<Quality, { pixelRatio: number; shadow: number; post: boolean }> = {
  low: { pixelRatio: 0.75, shadow: 1024, post: false },
  medium: { pixelRatio: 1, shadow: 2048, post: true },
  high: { pixelRatio: 1.5, shadow: 4096, post: true },
};

/** Owns the renderer, lights and the final image. WebGPU first, WebGL2 when it is missing. */
export class Stage3D {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.08, 120);
  readonly renderer: THREE.WebGPURenderer;
  private key: THREE.DirectionalLight | null = null;
  private pipeline: THREE.RenderPipeline | null = null;
  private post = true;

  constructor(canvas: HTMLCanvasElement, forceWebGL: boolean) {
    this.renderer = new THREE.WebGPURenderer({ canvas, antialias: true, forceWebGL, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene.background = new THREE.Color(0x14181c);
    this.scene.fog = new THREE.Fog(0x1c2329, 22, 78);
    this.scene.add(new THREE.HemisphereLight(0xb4c0c8, 0x8a7560, 2.3));

    // Cool rim from behind, so the character separates from the dark walls.
    const rim = new THREE.DirectionalLight(0x9dbfe0, 1.3);
    rim.position.set(-14, 9, -16);
    this.scene.add(rim, rim.target);
  }

  /** Called when the graphics card drops us, for example after a driver restart. */
  onLost?: () => void;

  async init(quality: Quality) {
    await this.renderer.init();
    this.renderer.onDeviceLost = () => this.onLost?.();
    this.setQuality(quality);
    this.buildPipeline();
  }

  get backend(): 'WebGPU' | 'WebGL2' {
    return (this.renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'WebGPU' : 'WebGL2';
  }

  setQuality(quality: Quality) {
    const p = PRESETS[quality];
    this.post = p.post;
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
    const key = (this.key = new THREE.DirectionalLight(0xffdcb0, 2.9));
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

  private buildPipeline() {
    const scenePass = pass(this.scene, this.camera);
    const color = scenePass.getTextureNode('output');
    const glow = bloom(color, 0.32, 0.55, 1.0);
    const edge = smoothstep(float(0.35), float(0.95), screenUV.sub(0.5).mul(vec2(1.15, 1)).length());
    this.pipeline = new THREE.RenderPipeline(this.renderer);
    this.pipeline.outputNode = vec4(mix(color.rgb.add(glow.rgb), color.rgb.mul(0.68), edge), 1);
  }
}
