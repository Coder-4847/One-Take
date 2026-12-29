import * as THREE from 'three/webgpu';
import type { PartName } from '../level/parts';
import type { Stage3D } from '../render/renderer';
import { discard, drawPart } from './levelScene';
import { fresh, localBox } from './placing';

const SIZE = 128;

/** Takes a small picture of each part, one at a time, so the shelf shows what you get. */
export class Thumbs {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(26, 1, 0.1, 200);
  private readonly target = new THREE.RenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, samples: 4 });
  private readonly waiting: { name: PartName; canvas: HTMLCanvasElement }[] = [];
  private busy = false;

  constructor(private readonly view: Stage3D) {
    const key = new THREE.DirectionalLight(0xfff0dc, 3.4), rim = new THREE.DirectionalLight(0x8fc0f0, 1.6);
    key.position.set(4, 7, 6);
    rim.position.set(-6, 3, -4);
    this.scene.add(new THREE.HemisphereLight(0xc4d4e4, 0x6a5a4c, 2.1), key, rim);
    this.scene.background = new THREE.Color(0x4a565f);
  }
  add(name: PartName, canvas: HTMLCanvasElement) {
    canvas.width = canvas.height = SIZE;
    this.waiting.push({ name, canvas });
  }

  /** Call between two pictures of the level. */
  async work() {
    if (this.busy) return;
    const i = this.waiting.findIndex((w) => w.canvas.offsetParent !== null);
    if (i < 0) return;
    this.busy = true;
    const [{ name, canvas }] = this.waiting.splice(i, 1);
    try {
      const p = { ...fresh(name), at: [0, 0, 0] as [number, number, number] }, { group } = drawPart(p, 7), { min, max } = localBox(p);
      const middle = new THREE.Vector3().fromArray(min).add(new THREE.Vector3().fromArray(max)).multiplyScalar(0.5), r = Math.max(0.3, Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2);
      const away = r / Math.sin((13 * Math.PI) / 180);
      this.camera.position.set(0.55, 0.42, 1).normalize().multiplyScalar(away).add(middle);
      this.camera.lookAt(middle);
      this.camera.near = Math.max(0.05, away - r * 2);
      this.camera.far = away + r * 3;
      this.camera.updateProjectionMatrix();
      this.scene.add(group);
      const { renderer } = this.view;
      renderer.setRenderTarget(this.target);
      renderer.render(this.scene, this.camera);
      renderer.setRenderTarget(null);
      const data = (await renderer.readRenderTargetPixelsAsync(this.target, 0, 0, SIZE, SIZE)) as Uint16Array;
      this.scene.remove(group);
      discard(group);
      this.draw(canvas, data, this.view.backend === 'WebGL2');
    } catch (error) {
      console.warn(`No picture of ${name}`, error);
    }
    this.busy = false;
  }

  private draw(canvas: HTMLCanvasElement, data: Uint16Array, flip: boolean) {
    const c = canvas.getContext('2d')!, image = c.createImageData(SIZE, SIZE), stride = data.length / SIZE;
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const from = (flip ? SIZE - 1 - y : y) * stride + x * 4, to = (y * SIZE + x) * 4;
      for (let k = 0; k < 3; k++) {
        const v = THREE.DataUtils.fromHalfFloat(data[from + k]), film = (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14);
        image.data[to + k] = 255 * Math.min(1, Math.max(0, film)) ** (1 / 2.2);
      }
      image.data[to + 3] = 255;
    }
    c.putImageData(image, 0, 0);
    canvas.dataset.done = '';
  }
}
