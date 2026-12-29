import * as THREE from 'three/webgpu';
import type { PrintName } from '../world/stageTypes';
import type { Node } from 'three/webgpu';
import { attribute, cameraPosition, color, float, fract, hash, instanceIndex, mix, mx_noise_float, normalView, positionLocal, positionViewDirection, positionWorld, reflector, sin, smoothstep, step, texture, time, uv, vec2, vec3 } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { damp, seededRandom } from '../core/math';
import { DOORS, ROOM } from '../world/noodleBar';
import { paint } from './stageMesh';
import { surfaceMaterial } from './surfaces';

const random = seededRandom(88);
export const flat = (g: THREE.BufferGeometry) => {
  const n = g.index ? g.toNonIndexed() : g;
  n.deleteAttribute('uv');
  return n;
};
export const box = (at: [number, number, number], size: [number, number, number], hex: number, variation = 0.05, grounded = false) =>
  paint(flat(new THREE.BoxGeometry(...size, Math.ceil(size[0]), Math.ceil(size[1]), Math.ceil(size[2])).translate(...at)), hex, variation, grounded, 6);

export function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** The market across the street: blurred signs, lantern strings and people under umbrellas. */
const street = () => canvasTexture(2048, 512, (c) => {
  const sky = c.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, '#0a1020');
  sky.addColorStop(0.55, '#1c1a2c');
  sky.addColorStop(1, '#2a1a20');
  c.fillStyle = sky;
  c.fillRect(0, 0, 2048, 512);
  const hues = ['#ff2d6f', '#18c7d8', '#ffb347', '#ff4a24', '#7be08a', '#ffe0a0'];
  c.filter = 'blur(5px)';
  for (let i = 0; i < 26; i++) {
    const x = random() * 2048, w = 60 + random() * 120, h = 180 + random() * 260;
    c.fillStyle = `rgba(${8 + random() * 16},${10 + random() * 14},${20 + random() * 18},0.9)`;
    c.fillRect(x, 512 - h, w, h);
    for (let k = 0; k < 5; k++) {
      c.fillStyle = random() > 0.4 ? 'rgba(255,196,120,0.55)' : 'rgba(120,190,220,0.35)';
      c.fillRect(x + 8 + random() * (w - 24), 512 - h + 14 + random() * (h - 120), 9, 13);
    }
  }
  for (let i = 0; i < 24; i++) {
    c.fillStyle = hues[i % hues.length];
    c.globalAlpha = 0.65 + random() * 0.35;
    const x = random() * 2048, y = 130 + random() * 200;
    if (random() > 0.5) c.fillRect(x, y, 18 + random() * 22, 70 + random() * 90);
    else c.fillRect(x, y, 70 + random() * 110, 20 + random() * 24);
  }
  for (let r = 0; r < 4; r++) for (let i = 0; i < 40; i++) {
    c.fillStyle = r % 2 ? '#ff5a2a' : '#ffc46a';
    c.beginPath();
    c.arc(i * 53 + r * 20, 120 + r * 46 + Math.sin(i * 0.5 + r) * 16, 8, 0, 7);
    c.fill();
  }
  c.globalAlpha = 1;
  c.fillStyle = '#0b0b10';
  for (let i = 0; i < 22; i++) {
    const x = random() * 2048, h = 120 + random() * 40;
    c.fillRect(x - 15, 512 - h, 30, h);
    c.beginPath();
    c.ellipse(x, 512 - h, 52, 24, 0, Math.PI, 0);
    c.fill();
  }
  c.filter = 'none';
});

/** The same people, the same lawns, the same low sun: what every window on Maple Loop looks out on. */
const lawns = () => canvasTexture(2048, 512, (c) => {
  const sky = c.createLinearGradient(0, 0, 0, 400);
  sky.addColorStop(0, '#4c6a86');
  sky.addColorStop(0.55, '#b98d68');
  sky.addColorStop(1, '#d89a58');
  c.fillStyle = sky;
  c.fillRect(0, 0, 2048, 512);
  c.filter = 'blur(5px)';
  for (let i = 0; i < 13; i++) {
    const x = i * 160 + random() * 40, w = 110 + random() * 40, h = 84 + random() * 40, y = 372;
    c.fillStyle = ['#7f8f8c', '#a98c6c', '#9c7566', '#8a8c66'][i % 4];
    c.fillRect(x, y - h, w, h);
    c.fillStyle = '#4a3733';
    c.beginPath();
    c.moveTo(x - 14, y - h);
    c.lineTo(x + w / 2, y - h - 58);
    c.lineTo(x + w + 14, y - h);
    c.fill();
    c.fillStyle = '#ffd68c';
    for (const k of [0.2, 0.62]) c.fillRect(x + w * k, y - h * 0.62, 18, 24);
  }
  for (let i = 0; i < 34; i++) {
    const x = random() * 2048, r = 30 + random() * 46;
    c.fillStyle = ['#4c5a2c', '#6a6a30', '#3a4a2c'][i % 3];
    c.beginPath();
    c.ellipse(x, 330 - r * 0.9, r, r * 0.9, 0, 0, 7);
    c.fill();
    c.fillRect(x - 5, 320 - r * 0.3, 10, 70 + r * 0.3);
  }
  c.fillStyle = '#7d8240';
  c.fillRect(0, 372, 2048, 140);
  c.fillStyle = '#e6dcc4';
  for (let x = 0; x < 2048; x += 17) c.fillRect(x, 392, 10, 74);
  c.fillRect(0, 408, 2048, 9);
  c.filter = 'none';
});
/** Trunks in the fog, one behind the other. */
const trunks = () => canvasTexture(2048, 512, (c) => {
  c.fillStyle = '#5d6e76';
  c.fillRect(0, 0, 2048, 512);
  c.filter = 'blur(4px)';
  for (let r = 0; r < 4; r++) for (let i = 0; i < 26; i++) {
    const x = random() * 2048, w = (5 + random() * 8) * (1 + r), v = 84 - r * 19;
    c.fillStyle = `rgb(${v * 0.82},${v},${v * 1.02})`;
    c.fillRect(x, 0, w, 512);
    for (let k = 0; k < 5; k++) c.fillRect(x - w * 2, 30 + k * 62 + random() * 30, w * 5, 4 + r * 3);
  }
  c.fillStyle = '#2c342e';
  c.fillRect(0, 440, 2048, 72);
  c.filter = 'none';
});
export type View = 'street' | 'lawns' | 'trunks';
const VIEWS = { street, lawns, trunks };

/** Glass with drops running down it, and the lights of the street bent in each one. */
export function windowMaterial(view: View = 'street') {
  const map = VIEWS[view]();
  const m = new THREE.MeshBasicNodeMaterial({ fog: false });
  /** Beads that sit still, and a few that run down in fits and starts. */
  const beads = (scale: number, seed: number, amount: number) => {
    const p = uv().mul(vec2(scale * 7.1, scale)), cell = p.floor(), k = hash(cell.x.mul(17.3).add(cell.y.mul(131.7)).add(seed));
    const off = vec2(hash(k.mul(911)), hash(k.mul(577))).sub(0.5).mul(0.6), d = p.fract().sub(0.5).sub(off);
    const size = hash(k.mul(313)).mul(0.13).add(0.03);
    return { bend: d, on: smoothstep(size, size.mul(0.45), d.length()).mul(step(float(1 - amount), k)) };
  };
  const runs = (scale: number, seed: number) => {
    const x = uv().x.mul(scale * 7.1).add(mx_noise_float(vec2(uv().y.mul(5), seed)).mul(0.35)), column = x.floor(), k = hash(column.add(seed));
    const y = fract(time.mul(k.mul(0.16).add(0.05)).add(hash(column.mul(3.3).add(seed))).add(sin(time.mul(k.mul(2).add(0.6)).add(column)).mul(0.03)));
    const above = uv().y.sub(float(1.15).sub(y.mul(1.3))), across = x.fract().sub(0.5).abs();
    const tail = smoothstep(float(0.06), float(0.015), across).mul(smoothstep(float(0.4), float(0), above)).mul(step(0, above));
    const head = smoothstep(float(0.02), float(0.008), vec2(across.mul(0.11), above).length());
    return tail.mul(0.3).add(head).mul(step(0.6, hash(column.mul(5.1).add(seed))));
  };
  const a = beads(26, 3, 0.4), b = beads(52, 9, 0.5), run = runs(5, 11).add(runs(8, 23).mul(0.8));
  const at = uv().sub(a.bend.mul(a.on).mul(0.05)).sub(b.bend.mul(b.on).mul(0.03)).add(vec2(mx_noise_float(uv().mul(vec2(60, 9)).add(vec2(0, time.mul(0.2)))).mul(0.003), run.mul(0.02)));
  const wet = a.on.mul(a.bend.y.mul(1.4).add(0.45)).add(b.on.mul(0.3)).add(run.mul(0.7)).saturate();
  if (view === 'lawns') {
    // A dry evening: the pane only bends the picture a little.
    m.colorNode = texture(map, uv().add(mx_noise_float(uv().mul(vec2(9, 4))).mul(0.004))).rgb.mul(1.25);
    return m;
  }
  m.colorNode = texture(map, at).rgb.mul(view === 'trunks' ? 1.05 : 1.7).add(vec3(0.26, 0.34, 0.42).mul(wet).mul(0.3)).add(vec3(0.012, 0.014, 0.022));
  return m;
}

export interface Sign { text: string; at: [number, number, number]; turn: number; height: number; hue: string; flicker?: number; paint?: boolean }
const SIGNS: Sign[] = [
  { text: 'LUCKY 8', at: [-0.2, 3.35, -6.28], turn: 0, height: 0.6, hue: '#ff3d6e' },
  { text: 'NOODLES', at: [7.9, 2.75, 2.45], turn: -90, height: 0.52, hue: '#ff9a3d' },
  { text: 'OPEN LATE', at: [-7.9, 2.75, 3.6], turn: 90, height: 0.4, hue: '#2fe0e8', flicker: 1 },
  { text: 'BEER', at: [5.4, 2.6, -6.38], turn: 0, height: 0.42, hue: '#7dffb0', flicker: 0.3 },
];

/** Tubes of light: a hot white core inside a coloured halo. */
export function neon(s: Sign) {
  const px = 200, pad = 110;
  const probe = document.createElement('canvas').getContext('2d')!;
  const font = `500 ${px}px "Barlow Condensed", sans-serif`;
  probe.font = font;
  const w = Math.ceil(probe.measureText(s.text).width) + s.text.length * 14 + pad * 2, h = px + pad * 2;
  const map = canvasTexture(w, h, (c) => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, w, h);
    c.font = font;
    c.letterSpacing = '14px';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    for (const [width, blur, alpha, color] of [[16, 60, 0.55, s.hue], [12, 22, 0.8, s.hue], [9, 0, 1, s.hue], [3, 0, 0.9, '#fff']] as const) {
      c.lineWidth = width;
      c.strokeStyle = c.shadowColor = color;
      c.shadowBlur = blur;
      c.globalAlpha = alpha;
      c.strokeText(s.text, pad, h / 2);
    }
  });
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const buzz = s.flicker ? mix(float(1), step(0.12, hash(time.mul(11).floor())).mul(step(0.35, sin(time.mul(0.7)).add(1.2))), float(s.flicker)).max(0.18) : float(1);
  m.colorNode = texture(map).rgb.mul(buzz).mul(2.1);
  const height = (s.height * h) / px;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry((height * w) / h, height), m);
  mesh.position.set(...s.at);
  mesh.rotation.y = (s.turn * Math.PI) / 180;
  return mesh;
}

/** Lettering sprayed on steel, worn where the wall is bumped into. It gives no light of its own. */
export function painted(s: Sign) {
  const px = 160, font = `700 ${px}px "Barlow Condensed", sans-serif`, probe = document.createElement('canvas').getContext('2d')!;
  probe.font = font;
  const w = Math.ceil(probe.measureText(s.text).width) + s.text.length * 8 + 20, h = px;
  const map = canvasTexture(w, h, (c) => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff';
    c.font = font;
    c.letterSpacing = '8px';
    c.textBaseline = 'middle';
    c.fillText(s.text, 10, h * 0.54);
  });
  const m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.colorNode = color(s.hue);
  const wear = smoothstep(float(-0.75), float(-0.25), mx_noise_float(positionWorld.mul(9)).add(mx_noise_float(positionWorld.mul(31)).mul(0.5)));
  m.opacityNode = texture(map).r.mul(wear).mul(0.82);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry((s.height * w) / h, s.height), m);
  mesh.position.set(...s.at);
  mesh.rotation.y = (s.turn * Math.PI) / 180;
  mesh.receiveShadow = true;
  return mesh;
}

/** Soft smoke that rises, spreads and thins out. One quad each, always facing the camera. */
export function steam(at: [number, number, number], width: number, height: number, amount: number, hue = 0xffd9b0) {
  const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
  const p = uv();
  const n = mx_noise_float(vec3(p.x.mul(2.4), p.y.mul(2.2).sub(time.mul(0.42)), time.mul(0.12).add(at[0]))).add(mx_noise_float(vec3(p.x.mul(5), p.y.mul(5).sub(time.mul(0.8)), at[0])).mul(0.45));
  const shape = smoothstep(float(0.5), float(0.08), p.x.sub(0.5).abs().div(p.y.mul(0.75).add(0.35))).mul(smoothstep(float(0), float(0.12), p.y)).mul(smoothstep(float(1), float(0.35), p.y));
  m.colorNode = color(hue);
  m.opacityNode = n.add(0.35).saturate().mul(shape).mul(amount);
  const s = new THREE.Sprite(m as unknown as THREE.SpriteMaterial);
  s.position.set(at[0], at[1] + height / 2, at[2]);
  s.scale.set(width, height, 1);
  return s;
}

/** A shaft of lit haze under a lamp. */
export function cone(at: [number, number, number], radius: number, height: number, hue: number, amount: number) {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
  const edge = positionViewDirection.dot(normalView).abs().pow(1.7);
  const drift = mx_noise_float(positionWorld.mul(vec3(1.3, 0.7, 1.3)).add(vec3(0, time.mul(-0.1), time.mul(0.07)))).mul(0.35).add(0.75);
  m.colorNode = color(hue).mul(edge).mul(uv().y.pow(1.6)).mul(drift).mul(smoothstep(float(1.2), float(3.2), positionWorld.sub(cameraPosition).length())).mul(amount);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.16, radius, height, 28, 1, true), m);
  mesh.position.set(at[0], at[1] - height / 2, at[2]);
  return mesh;
}

/** Dust that catches the light. */
export function motes(count: number, w = 14, d = 10) {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const r = (k: number) => hash(instanceIndex.add(k * 977));
  const t = time.mul(0.05);
  const place = vec3(
    r(1).sub(0.5).mul(w).add(sin(time.mul(0.3).add(r(4).mul(20))).mul(0.3)),
    fract(r(2).sub(t.mul(r(5).add(0.4)))).mul(3.2).add(0.2),
    r(3).sub(0.45).mul(d).add(sin(time.mul(0.23).add(r(6).mul(20))).mul(0.3)),
  );
  m.positionNode = positionLocal.mul(r(7).add(0.4)).add(place);
  m.colorNode = vec3(1, 0.74, 0.46).mul(sin(time.mul(r(8).add(0.6)).add(r(9).mul(9))).mul(0.5).add(0.55)).mul(0.5);
  const mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.0055), m, count);
  const one = new THREE.Matrix4();
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, one);
  mesh.frustumCulled = false;
  return mesh;
}

/** Old tiles with dirt in the joints. The alpha channel says how wet each spot is. */
function floorMaps() {
  const scale = 112, w = ROOM.x * 2 * scale + 3 * scale, h = ROOM.z * 2 * scale;
  const tiles = canvasTexture(w, h, (c) => {
    c.fillStyle = '#1b1616';
    c.fillRect(0, 0, w, h);
    const s = scale * 0.5;
    for (let y = 0; y < h / s; y++) for (let x = 0; x < w / s; x++) {
      const dark = (x + y) % 2 === 0, l = random() * 9;
      c.fillStyle = dark ? `hsl(${8 + random() * 10} 26% ${13 + l * 0.4}%)` : `hsl(${28 + random() * 10} 15% ${27 + l * 0.7}%)`;
      c.fillRect(x * s + 1.5, y * s + 1.5, s - 3, s - 3);
      if (random() < 0.08) {
        c.strokeStyle = 'rgba(12,9,9,0.7)';
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(x * s + random() * s, y * s);
        c.lineTo(x * s + random() * s, y * s + s * 0.5);
        c.lineTo(x * s + random() * s, y * s + s);
        c.stroke();
      }
    }
    for (let i = 0; i < 700; i++) {
      c.fillStyle = random() > 0.35 ? `rgba(16,10,9,${random() * 0.13})` : `rgba(190,160,120,${random() * 0.05})`;
      c.beginPath();
      c.ellipse(random() * w, random() * h, 20 + random() * 110, 12 + random() * 60, random() * 3, 0, 7);
      c.fill();
    }
    // Shade where furniture and walls meet the floor.
    c.shadowColor = 'rgba(4,2,2,0.95)';
    c.shadowBlur = 60;
    c.shadowOffsetX = w * 2;
    const shade = (x: number, z: number, sx: number, sz: number) => c.fillRect((x - sx / 2) * scale + w / 2 - w * 2, (z - sz / 2) * scale + h / 2, sx * scale, sz * scale);
    shade(-2.7, -3.7, 10.7, 0.7);
    shade(0, ROOM.z + 0.4, 20, 1);
    for (const x of [-1, 1]) shade(x * 8.2, 0, 1.6, 13);
    shade(4, -6.3, 8, 1.2);
  });
  return tiles;
}

/** Eight printed sheets, four across and two down. */
type Sheet = [paper: string, ink: string, one: string, two: string];
const PRINTS: Record<PrintName, Sheet[]> = {
  market: [
    ['#b8321f', '#f2dcae', 'FIGHT', 'NIGHT'], ['#e8d9b5', '#1f3f52', 'LUCKY', '8'], ['#1f5a63', '#f0c65a', 'HOT', 'SOUP'], ['#e2a233', '#6d1d15', 'BIG', 'BOWL'],
    ['#efe6cf', '#a3291c', 'ONE', 'TAKE'], ['#2a2630', '#ff6a5a', 'LIVE', 'MUSIC'], ['#d5c39a', '#2d4a34', 'TEA', '3'], ['#8a2a4a', '#f4d9c0', 'KARA', 'OKE'],
  ],
  suburb: [
    ['#d9a13a', '#5a2a1c', 'BLOCK', 'PARTY'], ['#e8dfc6', '#2f5558', 'GOOD', 'HOMES'], ['#2f6f73', '#f0e2b8', 'YARD', 'SALE'], ['#e9e2cf', '#a3391c', 'LOST', 'CAT'],
    ['#b5452c', '#f4e2c0', 'MAPLE', 'LEAGUE'], ['#dfe3d4', '#3a4a5a', 'SMILE', 'MORE'], ['#e0c468', '#33473a', 'BAKE', 'SALE'], ['#39506a', '#f0dcb0', 'SAFE', 'STREET'],
  ],
  transit: [
    ['#b5532a', '#f2e6c0', 'MIND', 'THE GAP'], ['#d8d6b8', '#2f5b45', 'NIGHT', 'LINE'], ['#2f5b45', '#e8dfa8', 'LAST', 'TRAIN'], ['#e0c23c', '#22282a', 'HOLD', 'TIGHT'],
    ['#e6e2cc', '#a3391c', 'STAND', 'CLEAR'], ['#22302c', '#d9d060', 'NEXT', 'STOP'], ['#cfcaa8', '#3a4a5a', 'LOST', 'AND FOUND'], ['#7a2f26', '#f0dcb0', 'NO', 'EXIT'],
  ],
  forest: [
    ['#c9a23c', '#2c2822', 'BEARS', 'HERE'], ['#ddd6bf', '#7a2f1c', 'MISSING', 'HIKER'], ['#4a5a3c', '#e8dcb0', 'PINE', 'FEST'], ['#b8542a', '#f0e0bc', 'NO', 'FIRES'],
    ['#e0dac6', '#33473a', 'SAW', 'CREW'], ['#3a4a50', '#e0d0a0', 'NIGHT', 'SHIFT'], ['#d0c8b0', '#a3391c', 'KEEP', 'OUT'], ['#6a4a2c', '#f0dcb0', 'DEAD', 'WOOD'],
  ],
  port: [
    ['#d8a32c', '#1f2628', 'LOOK', 'UP'], ['#d9d6c8', '#a3391c', 'HARD HAT', 'AREA'], ['#1f4a58', '#f0c65a', 'SAILS AT', 'DAWN'], ['#b5431f', '#f2e6c0', 'NO', 'SMOKING'],
    ['#dfe0d6', '#1f3f52', 'HOLD', 'THE RAIL'], ['#22302f', '#e8b04a', 'UNION', 'HALL'], ['#c9c2a8', '#2f4a52', 'TIDE', 'TABLE'], ['#7a2f26', '#f0dcb0', '900 KG', 'LIMIT'],
  ],
};
export const posterPrints = (of: PrintName = 'market') => canvasTexture(1024, 512, (c) => {
  const sheets = PRINTS[of];
  sheets.forEach(([paper, ink, one, two], i) => {
    const x = (i % 4) * 256, y = Math.floor(i / 4) * 256;
    c.save();
    c.beginPath();
    c.rect(x, y, 256, 256);
    c.clip();
    c.fillStyle = paper;
    c.fillRect(x, y, 256, 256);
    c.fillStyle = ink;
    if (i % 3 === 0) {
      c.globalAlpha = 0.9;
      for (let k = 0; k < 16; k++) {
        c.beginPath();
        c.moveTo(x + 128, y + 150);
        c.arc(x + 128, y + 150, 260, (k / 16) * 6.283, ((k + 0.45) / 16) * 6.283);
        c.fill();
      }
      c.globalAlpha = 1;
      c.fillStyle = paper;
      c.fillRect(x + 14, y + 62, 228, 142);
      c.fillStyle = ink;
    } else if (i % 3 === 1) {
      c.beginPath();
      c.arc(x + 128, y + 40, 24, 0, 7);
      c.fill();
    } else c.fillRect(x + 14, y + 14, 228, 26);
    c.textAlign = 'center';
    c.font = '600 82px "Barlow Condensed", sans-serif';
    c.fillText(one, x + 128, y + 134, 218);
    c.fillText(two, x + 128, y + 208, 218);
    for (let k = 0; k < 60; k++) {
      c.fillStyle = `rgba(20,14,10,${random() * 0.14})`;
      c.fillRect(x + random() * 256, y + random() * 256, random() * 60, random() * 14);
    }
    c.restore();
  });
});

export interface BarSet {
  group: THREE.Group;
  /** Neighbouring blows set the lamps swinging. */
  jolt: (x: number, z: number, power: number) => void;
  /** The hot food at this spot is gone. Without a spot everything is served again. */
  spill: (x?: number, z?: number) => void;
  update: (dt: number, bodies: { x: number; z: number; speed: number; facing: number }[]) => void;
  /** How far a ship or something that hangs leans, -1 to 1. The world outside moves the other way. */
  rock?: (lean: number) => void;
  /** Told when lightning strikes, with the seconds until it can be heard. */
  onThunder?: (tell: (after: number) => void) => void;
  /** `particles` from 0 for few to 2 for most. */
  setQuality: (reflections: number, particles?: number) => void;
}

/** Everything in the noodle bar that is only there to be seen. */
export function buildBarSet(): BarSet {
  const group = new THREE.Group();
  // Real materials: glazed tiles below, old plaster above, wood overhead.
  const tiled = surfaceMaterial('tile'), plastered = surfaceMaterial('plaster'), planks = surfaceMaterial('wood'), steel = surfaceMaterial('metal');
  const matte = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.62, flatShading: true });
  // Broad brush marks, so big walls are never one flat colour.
  const strokes = mx_noise_float(positionWorld.mul(vec3(1.7, 3.1, 1.7))).mul(0.16).add(mx_noise_float(positionWorld.mul(vec3(7, 2, 7))).mul(0.09)).add(1);
  matte.colorNode = attribute('color', 'vec3').mul(strokes);
  const add = (parts: THREE.BufferGeometry[], material: THREE.Material = matte, cast = false) => {
    const mesh = new THREE.Mesh(mergeGeometries(parts), material);
    mesh.receiveShadow = true;
    mesh.castShadow = cast;
    group.add(mesh);
    return mesh;
  };
  const { x: X, z: Z, height: H } = ROOM;

  // Walls: tiles below, plaster above, posts and beams.
  const walls: THREE.BufferGeometry[] = [], lowWalls: THREE.BufferGeometry[] = [], posts: THREE.BufferGeometry[] = [];
  const plaster = 0x4b7c78, low = 0x8a3a2c, post = 0x4d2e22, trim = 0x7a4a30;
  const side = (s: number, from: number, to: number, y0: number, y1: number, hex: number) =>
    (y0 === 0 ? lowWalls : walls).push(box([s * (X + 0.1), (y0 + y1) / 2, (from + to) / 2], [0.2, y1 - y0, to - from], hex, 0.045, y0 === 0));
  for (const [s, door] of [[-1, DOORS.left], [1, DOORS.right]] as const) {
    const a = door - 0.68, b = door + 0.68;
    for (const [from, to] of [[-Z, a], [b, Z]]) {
      side(s, from, to, 0, 1.15, low);
      side(s, from, to, 1.15, H, plaster);
      posts.push(box([s * (X - 0.01), 1.17, (from + to) / 2], [0.06, 0.07, to - from], trim));
    }
    side(s, a, b, 2.3, H, plaster);
    for (const z of [-4.4, 5.2, s < 0 ? 2.05 : -0.15]) posts.push(box([s * (X - 0.02), H / 2, z], [0.14, H, 0.2], post));
  }
  lowWalls.push(box([0, 0.58, -Z - 0.1], [X * 2, 1.15, 0.2], low, 0.045, true));
  walls.push(box([0, 2.55, -Z - 0.1], [X * 2, 2.8, 0.2], plaster, 0.045));
  // Front: a low wall, posts between the panes, a lintel.
  lowWalls.push(box([0, 0.4, Z + 0.1], [X * 2, 0.8, 0.2], low, 0.045, true));
  posts.push(box([0, 0.83, Z + 0.02], [X * 2, 0.07, 0.34], trim));
  walls.push(box([0, 3.45, Z + 0.1], [X * 2, 0.9, 0.2], plaster));
  for (const x of [-8, -4.8, -1.6, 1.6, 4.8, 8]) posts.push(box([x, 1.95, Z + 0.05], [0.16, 2.3, 0.22], post));
  posts.push(box([0, 2.45, Z + 0.04], [X * 2, 0.06, 0.1], post));
  add(walls, plastered);
  add(lowWalls, tiled);
  add(posts, planks);
  const pipes: THREE.BufferGeometry[] = [];
  const ceiling: THREE.BufferGeometry[] = [box([0, H + 0.1, 0], [X * 2 + 3, 0.2, Z * 2], 0x33231f)];
  for (let x = -7; x <= 7; x += 2.8) ceiling.push(box([x, H - 0.1, 0], [0.16, 0.22, Z * 2], 0x2c1b16));
  // A duct with joints runs the length of the room.
  pipes.push(box([0, H - 0.42, 1.2], [X * 2, 0.34, 0.42], 0x4d5558));
  for (let x = -7.5; x < 8; x += 1.5) pipes.push(box([x, H - 0.42, 1.2], [0.05, 0.38, 0.46], 0x343b3e));
  add(ceiling, planks);
  add(pipes, steel);

  const panes = new THREE.Mesh(new THREE.PlaneGeometry(X * 2, 2.24), windowMaterial());
  panes.position.set(0, 1.92, Z + 0.13);
  panes.rotation.y = Math.PI;
  group.add(panes);
  // Light at the end of each passage.
  for (const [s, z, hex] of [[-1, DOORS.left, 0x2fd08a], [1, DOORS.right, 0xff4426]] as const) {
    const m = new THREE.MeshBasicNodeMaterial();
    m.colorNode = color(hex).mul(uv().y.mul(0.8).add(0.12)).mul(0.9);
    const end = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.4), m);
    end.position.set(s * 9.46, 1.2, z);
    end.rotation.y = -s * Math.PI * 0.5;
    group.add(end);
  }

  // Menu boards over the counter, with the light of the kitchen behind them.
  const board = canvasTexture(1024, 200, (c) => {
    c.fillStyle = '#d9b06a';
    c.fillRect(0, 0, 1024, 200);
    const dishes = [['BEEF', '8'], ['PORK', '7'], ['DUCK', '9'], ['TOFU', '6'], ['CRAB', '12'], ['EGG', '5']];
    dishes.forEach(([name, price], i) => {
      const x = i * 171 + 6;
      c.fillStyle = i % 2 ? '#a3291c' : '#efe0ba';
      c.fillRect(x, 8, 158, 184);
      c.fillStyle = i % 2 ? '#f5e3b5' : '#7d1f16';
      c.textAlign = 'center';
      c.font = '600 62px "Barlow Condensed", sans-serif';
      c.fillText(name, x + 79, 84);
      c.font = '600 78px "Barlow Condensed", sans-serif';
      c.fillText(price, x + 79, 164);
    });
  });
  for (const x of [-5.6, -0.4]) {
    const m = new THREE.MeshStandardNodeMaterial({ map: board, roughness: 0.6 });
    m.emissiveNode = texture(board).rgb.mul(0.34);
    const b = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.62, 0.05), m);
    b.position.set(x, 2.74, -3.7);
    b.castShadow = true;
    group.add(b);
  }
  for (const s of SIGNS) group.add(neon(s));

  // Posters and hand-written specials, pasted over each other for years.
  const prints = posterPrints();
  const paperMaterial = new THREE.MeshStandardMaterial({ map: prints, roughness: 0.95 });
  const sheets: THREE.BufferGeometry[] = [];
  const sheet = (i: number, side: number, along: number, y: number, w: number, tilt: number) => {
    const g = new THREE.PlaneGeometry(w, w * 1.35), t = g.getAttribute('uv');
    for (let k = 0; k < t.count; k++) t.setXY(k, ((i % 4) + t.getX(k)) / 4, 1 - (Math.floor(i / 4) + 1 - t.getY(k)) / 2);
    g.rotateZ(tilt);
    if (side === 0) g.translate(along, y, -Z + 0.012 + sheets.length * 0.0006);
    else g.rotateY((-side * Math.PI) / 2).translate(side * (X - 0.012 - sheets.length * 0.0006), y, along);
    sheets.push(g);
  };
  for (const [i, s, a, y, w, t] of [
    [0, -1, 1.72, 1.9, 0.52, 0.03], [3, -1, -0.45, 1.75, 0.42, -0.05], [6, -1, -0.95, 2.1, 0.36, 0.04], [5, -1, -2.6, 1.9, 0.6, 0.01], [1, -1, -3.35, 1.8, 0.45, -0.04], [2, -1, 4.6, 1.75, 0.44, 0.03], [7, -1, 5.7, 1.9, 0.5, -0.02],
    [4, 1, -0.75, 1.9, 0.5, -0.03], [2, 1, 0.3, 2.0, 0.42, 0.04], [0, 1, -3.3, 1.9, 0.6, 0.02], [7, 1, -4.0, 1.75, 0.44, -0.05], [6, 1, 4.6, 1.95, 0.46, 0.03], [5, 1, 5.6, 1.8, 0.5, -0.02],
    [3, 0, 3.05, 1.95, 0.5, 0.03], [1, 0, 6.1, 1.95, 0.46, 0.04], [4, 0, 6.8, 2.05, 0.56, -0.02], [0, 0, 7.45, 1.85, 0.42, 0.05],
  ] as const) sheet(i, s, a, y, w, t);
  const wallPaper = new THREE.Mesh(mergeGeometries(sheets), paperMaterial);
  wallPaper.receiveShadow = true;
  group.add(wallPaper);

  // Rows of cans in the fridge, lit from behind.
  const cans: THREE.BufferGeometry[] = [];
  for (let row = 0; row < 5; row++) {
    cans.push(box([4.1, 0.3 + row * 0.33, -5.62], [1.1, 0.02, 0.05], 0x20262a, 0));
    for (let i = 0; i < 11; i++) {
      const g = flat(new THREE.CylinderGeometry(0.038, 0.038, 0.2, 8).translate(3.62 + i * 0.096, 0.42 + row * 0.33, -5.6));
      if (random() > 0.1) cans.push(paint(g, [0xb33324, 0x2f7d8a, 0xd9a13a, 0x3d7a4a, 0xd8d2c0][(row * 2 + (i >> 2)) % 5], 0.06, false));
    }
  }
  for (const x of [3.52, 4.1, 4.68]) cans.push(box([x, 1.08, -5.58], [0.05, 1.75, 0.05], 0x2b3236, 0));
  add(cans);

  // Kitchen glow behind the counter.
  const fire = new THREE.MeshBasicNodeMaterial({ fog: false });
  fire.colorNode = mix(vec3(1.6, 0.35, 0.05), vec3(0.5, 0.9, 2.2), uv().y.mul(0.8)).mul(mx_noise_float(vec3(uv().x.mul(30), time.mul(6), 0)).mul(0.4).add(1));
  for (const x of [-5.7, -4.6, -3.5]) {
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.05, 14, 1, true), fire);
    f.position.set(x, 0.965, -6);
    group.add(f);
    group.add(steam([x, 1.35, -5.95], 0.9, 1.5, 0.42));
  }
  const hot: THREE.Sprite[] = [];
  for (const [x, y, z] of [[-6.55, 0.8, 3.3], [6.5, 0.8, 1.2], [-1.3, 1.1, -3.6], [-5.9, 1.1, -3.6]] as const) {
    const s = steam([x, y, z], 0.34, 0.7, 0.2, 0xffe4c4);
    hot.push(s);
    group.add(s);
  }

  // Hanging lamps that swing.
  const lamps: { pivot: THREE.Group; x: number; z: number; vx: number; vz: number; kind: 'shade' | 'lantern' }[] = [];
  const shade = mergeGeometries([paint(flat(new THREE.CylinderGeometry(0.05, 0.3, 0.2, 14, 1, true)), 0x8f2a1c, 0.05, false), paint(flat(new THREE.CylinderGeometry(0.006, 0.006, 1.2, 5).translate(0, 0.68, 0)), 0x111111, 0, false)]);
  const shadeMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.2, flatShading: true, side: THREE.DoubleSide });
  const bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc583).multiplyScalar(4) });
  for (const x of [-6.6, -4.2, -1.8, 0.6]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, H - 0.2, -2.9);
    const body = new THREE.Mesh(shade, shadeMaterial), light = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), bulb);
    body.position.y = -1.28;
    light.position.y = -1.34;
    pivot.add(body, light);
    group.add(pivot, cone([x, H - 1.5, -2.9], 0.95, 2.1, 0xffa45a, 0.2));
    lamps.push({ pivot, x: 0, z: 0, vx: 0, vz: 0, kind: 'shade' });
  }
  const paper = new THREE.SphereGeometry(0.2, 12, 9).scale(1, 0.86, 1);
  const lantern = new THREE.MeshBasicNodeMaterial();
  const ribs = sin(uv().y.mul(70)).mul(0.12).add(0.9);
  lantern.colorNode = mix(vec3(0.75, 0.06, 0.02), vec3(2.3, 0.62, 0.16), positionViewDirection.dot(normalView).saturate().pow(1.6)).mul(ribs);
  for (const [x, z] of [[-6.6, 5.5], [-3.3, 5.7], [0, 5.5], [3.3, 5.7], [6.6, 5.5], [6.9, -0.7], [-6.9, 1.8], [-6.9, -0.6]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, H - 0.1, z);
    const l = new THREE.Mesh(paper, lantern), cord = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.7, 4), shadeMaterial);
    l.position.y = -0.86;
    cord.position.y = -0.35;
    pivot.add(l, cord);
    group.add(pivot);
    lamps.push({ pivot, x: 0, z: 0, vx: 0, vz: 0, kind: 'lantern' });
  }

  // Cloth in both doorways, cut into strips that part around whoever comes through.
  const strips: { pivot: THREE.Group; side: number; angle: number; speed: number }[] = [];
  const cloth = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, side: THREE.DoubleSide });
  cloth.colorNode = mix(vec3(0.03, 0.09, 0.13), vec3(0.5, 0.42, 0.3), step(0.33, uv().y).mul(step(uv().y, 0.45))).mul(strokes);
  for (const [s, z] of [[-1, DOORS.left], [1, DOORS.right]] as const) for (let i = 0; i < 5; i++) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 7.98, 2.2, z + (i - 2) * 0.27);
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.265, 1.25), cloth);
    strip.rotation.y = Math.PI / 2;
    strip.position.y = -0.625;
    strip.castShadow = true;
    pivot.add(strip);
    group.add(pivot);
    strips.push({ pivot, side: s, angle: 0, speed: 0 });
  }
  group.add(motes(150));

  // Floor: tiles under a film of water that mirrors the neon.
  const tiles = floorMaps();
  const floor = new THREE.MeshStandardNodeMaterial({ map: tiles });
  const spot = positionWorld.xz;
  const wet = smoothstep(float(-0.12), float(0.42), mx_noise_float(vec3(spot.mul(0.42), 3)).add(mx_noise_float(vec3(spot.mul(1.3), 7)).mul(0.4)));
  floor.roughnessNode = mix(float(0.5), float(0.13), wet);
  const dryEmissive = floor.emissiveNode;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(X * 2 + 3, Z * 2), floor);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);
  let mirror: ReturnType<typeof reflector> | null = null;
  let level = -1;
  const setQuality = (reflections: number) => {
    if (reflections === level) return;
    level = reflections;
    if (mirror) {
      ground.remove(mirror.target);
      mirror.dispose();
      mirror = null;
    }
    if (reflections > 0) {
      mirror = reflector({ resolutionScale: reflections, bounces: false });
      // Several looks at the mirror, spread out along the view, smear lights into long soft streaks.
      const wave = mx_noise_float(vec3(spot.mul(vec2(5, 13)), 1)).mul(mix(float(0.006), float(0.0015), wet));
      const base = mirror.uvNode!;
      const spread = mix(float(0.034), float(0.012), wet);
      let sum: Node<'vec3'> = vec3(0);
      const taps = [-1, -0.45, 0, 0.4, 1];
      for (const [i, t] of taps.entries()) sum = sum.add(mirror.sample(base.add(vec2(wave.mul(i % 2 ? 1 : -0.6), spread.mul(t)))).rgb.min(vec3(2.2)));
      const glance = positionViewDirection.dot(normalView).saturate().oneMinus().pow(3).mul(0.8).add(0.1);
      floor.emissiveNode = sum.div(taps.length).mul(glance).mul(mix(float(0.3), float(0.95), wet));
      ground.add(mirror.target);
    } else floor.emissiveNode = dryEmissive;
    floor.needsUpdate = true;
  };

  let clock = 0;
  return {
    group,
    setQuality,
    spill: (x, z) => {
      for (const s of hot) if (x === undefined || Math.hypot(s.position.x - x, s.position.z - z!) < 0.6) s.visible = x === undefined;
    },
    jolt: (x, z, power) => {
      for (const l of lamps) {
        const dx = l.pivot.position.x - x, dz = l.pivot.position.z - z, d = Math.hypot(dx, dz) + 0.6;
        const k = (power * 2.6) / (d * d + 1);
        l.vx += (dz / d) * k;
        l.vz -= (dx / d) * k;
      }
    },
    update: (dt, bodies) => {
      if (dt <= 0) return;
      clock += dt;
      lamps.forEach((l, i) => {
        l.vx += (-l.x * 9 + Math.sin(clock * 0.9 + i * 2) * 0.05) * dt;
        l.vz += (-l.z * 9 + Math.cos(clock * 0.7 + i) * 0.05) * dt;
        l.vx = damp(l.vx, 0, 1.1, dt);
        l.vz = damp(l.vz, 0, 1.1, dt);
        l.x += l.vx * dt;
        l.z += l.vz * dt;
        l.pivot.rotation.set(l.x, 0, l.z);
      });
      for (const s of strips) {
        const p = s.pivot.position;
        let want = Math.sin(clock * 1.3 + p.z * 5) * 0.03;
        for (const b of bodies) {
          const dx = b.x - p.x, dz = b.z - p.z;
          if (Math.abs(dz) < 0.34 && Math.abs(dx) < 0.75) want += (Math.sin(b.facing) > 0 ? 1 : -1) * 1.15 * (1 - Math.abs(dx) / 0.75) * Math.min(1, b.speed / 2 + 0.3);
        }
        s.speed += ((want - s.angle) * 70 - s.speed * 5.5) * dt;
        s.angle += s.speed * dt;
        p.x = s.side * 7.98;
        s.pivot.rotation.z = s.angle;
      }
    },
  };
}
