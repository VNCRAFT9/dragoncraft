import * as THREE from "three";

export type MobKind = "zombie" | "skeleton" | "spider" | "ogre" | "cow" | "pig" | "dragon" | "player" | "fb" | "arrow";

export interface Model {
  root: THREE.Group;
  parts: Record<string, THREE.Object3D>;
  kind: MobKind;
}

const geos = new Map<string, THREE.BoxGeometry>();
const mats = new Map<number, THREE.MeshLambertMaterial>();
function geo(w: number, h: number, d: number) {
  const k = w + "," + h + "," + d;
  let g = geos.get(k);
  if (!g) {
    g = new THREE.BoxGeometry(w, h, d);
    geos.set(k, g);
  }
  return g;
}
function mat(c: number) {
  let m = mats.get(c);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color: c });
    mats.set(c, m);
  }
  return m;
}
function mk(parent: THREE.Object3D, w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo(w, h, d), mat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}
function glow(parent: THREE.Object3D, w: number, h: number, d: number, r: number, g: number, b: number, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), toneMapped: false }));
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
function grp(parent: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

function humanoid(kind: MobKind, o: { skin: number; shirt: number; pants: number; hair?: number; scale?: number; thin?: boolean; arms?: boolean; eyes?: [number, number, number] }): Model {
  const root = new THREE.Group();
  const s = o.thin ? 0.7 : 1;
  const body = grp(root);
  mk(body, 0.5 * (o.thin ? 0.9 : 1), 0.7, 0.28, o.shirt, 0, 1.05, 0);
  const head = grp(body, 0, 1.4, 0);
  mk(head, 0.48, 0.48, 0.48, o.skin, 0, 0.26, 0);
  if (o.hair !== undefined) mk(head, 0.5, 0.14, 0.5, o.hair, 0, 0.5, -0.0);
  const eye = o.eyes ?? [0.05, 0.05, 0.08];
  glow(head, 0.1, 0.06, 0.02, eye[0], eye[1], eye[2], -0.11, 0.3, 0.245);
  glow(head, 0.1, 0.06, 0.02, eye[0], eye[1], eye[2], 0.11, 0.3, 0.245);
  const armL = grp(body, 0.36 * (o.thin ? 0.9 : 1) + 0.0, 1.38, 0);
  const armR = grp(body, -0.36 * (o.thin ? 0.9 : 1), 1.38, 0);
  mk(armL, 0.2 * s + 0.1, 0.7, 0.2 * s + 0.1, o.skin, 0, -0.3, 0);
  mk(armR, 0.2 * s + 0.1, 0.7, 0.2 * s + 0.1, o.skin, 0, -0.3, 0);
  const legL = grp(body, 0.13, 0.7, 0);
  const legR = grp(body, -0.13, 0.7, 0);
  mk(legL, 0.22 * s + 0.08, 0.7, 0.24 * s + 0.06, o.pants, 0, -0.35, 0);
  mk(legR, 0.22 * s + 0.08, 0.7, 0.24 * s + 0.06, o.pants, 0, -0.35, 0);
  if (o.arms) {
    armL.rotation.x = -1.35;
    armR.rotation.x = -1.35;
  }
  if (o.scale) root.scale.setScalar(o.scale);
  return { root, parts: { head, armL, armR, legL, legR, body }, kind };
}

function quadruped(kind: MobKind, c: { body: number; head: number; leg: number; patch?: number; snout?: number; size: number }): Model {
  const root = new THREE.Group();
  const z = c.size;
  const body = grp(root);
  mk(body, 0.7 * z, 0.6 * z, 1.1 * z, c.body, 0, 0.75 * z, 0);
  if (c.patch !== undefined) {
    mk(body, 0.72 * z, 0.3 * z, 0.4 * z, c.patch, 0, 0.82 * z, 0.2 * z);
    mk(body, 0.3 * z, 0.62 * z, 0.4 * z, c.patch, 0.2 * z, 0.75 * z, -0.3 * z);
  }
  const head = grp(body, 0, 0.95 * z, 0.62 * z);
  mk(head, 0.5 * z, 0.45 * z, 0.45 * z, c.head, 0, 0, 0.1 * z);
  if (c.snout !== undefined) mk(head, 0.28 * z, 0.2 * z, 0.14 * z, c.snout, 0, -0.07 * z, 0.36 * z);
  glow(head, 0.07 * z, 0.07 * z, 0.02, 0.02, 0.02, 0.02, -0.14 * z, 0.08 * z, 0.33 * z);
  glow(head, 0.07 * z, 0.07 * z, 0.02, 0.02, 0.02, 0.02, 0.14 * z, 0.08 * z, 0.33 * z);
  const legs: THREE.Group[] = [];
  for (const [lx, lz] of [[-0.22, -0.4], [0.22, -0.4], [-0.22, 0.4], [0.22, 0.4]]) {
    const l = grp(root, lx * z, 0.45 * z, lz * z);
    mk(l, 0.2 * z, 0.45 * z, 0.2 * z, c.leg, 0, -0.22 * z, 0);
    legs.push(l);
  }
  return { root, parts: { head, l0: legs[0], l1: legs[1], l2: legs[2], l3: legs[3], body }, kind };
}

function spider(): Model {
  const root = new THREE.Group();
  const body = grp(root);
  mk(body, 0.9, 0.5, 1.0, 0x2a2428, 0, 0.55, -0.2);
  mk(body, 0.6, 0.45, 0.55, 0x3a3034, 0, 0.55, 0.45);
  glow(body, 0.1, 0.1, 0.03, 3, 0.1, 0.1, -0.14, 0.62, 0.74);
  glow(body, 0.1, 0.1, 0.03, 3, 0.1, 0.1, 0.14, 0.62, 0.74);
  const parts: Record<string, THREE.Object3D> = { body };
  for (let i = 0; i < 8; i++) {
    const side = i < 4 ? -1 : 1;
    const k = i % 4;
    const l = grp(root, side * 0.4, 0.55, 0.35 - k * 0.3);
    mk(l, 0.9, 0.08, 0.08, 0x1e1a1c, side * 0.45, 0, 0);
    mk(l, 0.08, 0.6, 0.08, 0x1e1a1c, side * 0.9, -0.28, 0);
    l.rotation.y = side * (0.35 - k * 0.22);
    l.userData.base = l.rotation.y;
    parts["leg" + i] = l;
  }
  return { root, parts, kind: "spider" };
}

export interface DragonPalette {
  body: number;
  belly: number;
  membrane: number;
  spike: number;
  eye: [number, number, number];
}
export const DRAGON_PAL: DragonPalette[] = [
  { body: 0x8a1a14, belly: 0xd9a060, membrane: 0xa82a1a, spike: 0x2a0a08, eye: [3, 1.6, 0.2] },
  { body: 0x9fc8e8, belly: 0xeaf4ff, membrane: 0x6a9ed0, spike: 0xffffff, eye: [0.6, 2.4, 3] },
  { body: 0x4a3a8a, belly: 0xe0c860, membrane: 0x7a5ad0, spike: 0x2a1a50, eye: [3, 3, 0.8] },
];
export const DRAGON_NAMES = ["Hỏa Long", "Băng Long", "Lôi Long"];
export const DRAGON_SCALE = 1.7;

function dragon(variant: number): Model {
  const pal = DRAGON_PAL[variant % 3];
  const root = new THREE.Group();
  const body = grp(root);
  mk(body, 1.6, 1.4, 3.2, pal.body, 0, 0, 0);
  mk(body, 1.2, 0.5, 3.0, pal.belly, 0, -0.6, 0);
  for (let i = 0; i < 5; i++) mk(body, 0.2, 0.45, 0.3, pal.spike, 0, 0.9, -1.2 + i * 0.6);
  // neck
  const neck = grp(body);
  mk(neck, 0.9, 0.9, 1.1, pal.body, 0, 0.7, 1.9);
  mk(neck, 0.8, 0.8, 1.0, pal.body, 0, 1.2, 2.5);
  mk(neck, 0.75, 0.75, 1.0, pal.body, 0, 1.7, 2.9);
  mk(neck, 0.7, 0.2, 0.3, pal.spike, 0, 2.15, 2.7);
  const head = grp(neck, 0, 2.1, 3.5);
  mk(head, 0.95, 0.75, 1.3, pal.body, 0, 0, 0);
  mk(head, 0.62, 0.42, 0.9, pal.body, 0, -0.1, 1.0);
  const jaw = grp(head, 0, -0.32, 0.4);
  mk(jaw, 0.6, 0.18, 1.2, pal.belly, 0, 0, 0.6);
  mk(head, 0.15, 0.15, 0.8, pal.spike, 0.32, 0.5, -0.5).rotation.x = -0.5;
  mk(head, 0.15, 0.15, 0.8, pal.spike, -0.32, 0.5, -0.5).rotation.x = -0.5;
  glow(head, 0.16, 0.14, 0.06, pal.eye[0], pal.eye[1], pal.eye[2], 0.4, 0.15, 0.55);
  glow(head, 0.16, 0.14, 0.06, pal.eye[0], pal.eye[1], pal.eye[2], -0.4, 0.15, 0.55);
  // tail
  const tail: THREE.Group[] = [];
  let parent: THREE.Object3D = body;
  let z = -1.6;
  const sizes = [1.2, 1.0, 0.85, 0.7, 0.55, 0.4];
  for (let i = 0; i < sizes.length; i++) {
    const t = grp(parent, 0, 0, z);
    mk(t, sizes[i], sizes[i] * 0.85, 1.3, pal.body, 0, 0, -0.55);
    if (i % 2 === 0) mk(t, 0.18, 0.35, 0.3, pal.spike, 0, sizes[i] * 0.55, -0.5);
    tail.push(t);
    parent = t;
    z = -1.2;
  }
  // wings
  const mkWing = (side: number) => {
    const w = grp(body, 0.8 * side, 0.6, 0.4);
    const inner = grp(w);
    mk(inner, 3.0, 0.3, 0.38, pal.body, 1.5, 0, 0);
    mk(inner, 3.0, 0.05, 2.4, pal.membrane, 1.5, -0.1, -1.2);
    const tip = grp(inner, 3.0, 0, 0);
    mk(tip, 2.8, 0.22, 0.3, pal.body, 1.4, 0, -0.2);
    mk(tip, 2.8, 0.04, 2.0, pal.membrane, 1.4, -0.08, -1.1);
    if (side < 0) w.scale.x = -1;
    return { w, tip };
  };
  const wl = mkWing(1);
  const wr = mkWing(-1);
  // legs
  const legs: THREE.Group[] = [];
  for (const [lx, lz] of [[-0.75, 1.0], [0.75, 1.0], [-0.75, -1.0], [0.75, -1.0]]) {
    const l = grp(body, lx, -0.6, lz);
    mk(l, 0.5, 1.0, 0.6, pal.body, 0, -0.5, 0);
    mk(l, 0.55, 0.2, 0.9, pal.spike, 0, -1.05, 0.2);
    legs.push(l);
  }
  root.scale.setScalar(DRAGON_SCALE);
  const parts: Record<string, THREE.Object3D> = {
    body, neck, head, jaw, wl: wl.w, wlt: wl.tip, wr: wr.w, wrt: wr.tip, l0: legs[0], l1: legs[1], l2: legs[2], l3: legs[3],
  };
  tail.forEach((t, i) => (parts["t" + i] = t));
  return { root, parts, kind: "dragon" };
}

function projectile(kind: "fb" | "arrow", variant: number): Model {
  const root = new THREE.Group();
  if (kind === "fb") {
    const cols: [number, number, number][] = [[4, 1.4, 0.2], [0.8, 2.6, 4], [2.6, 1.6, 4.5]];
    const c = cols[variant % 3];
    glow(root, 0.9, 0.9, 0.9, c[0], c[1], c[2]);
    const o = glow(root, 1.4, 1.4, 1.4, c[0] * 0.3, c[1] * 0.3, c[2] * 0.3);
    o.rotation.set(0.7, 0.7, 0);
    (o.material as THREE.MeshBasicMaterial).transparent = true;
    (o.material as THREE.MeshBasicMaterial).opacity = 0.5;
  } else {
    mk(root, 0.06, 0.06, 0.9, 0x8a6330);
    mk(root, 0.1, 0.1, 0.15, 0xdddddd, 0, 0, 0.5);
    mk(root, 0.2, 0.02, 0.2, 0xffffff, 0, 0, -0.4);
  }
  return { root, parts: {}, kind };
}

export function createModel(kind: MobKind, variant = 0): Model {
  switch (kind) {
    case "zombie":
      return humanoid("zombie", { skin: 0x5a8a4a, shirt: 0x2a6aa8, pants: 0x3a3a8a, arms: true, eyes: [2, 0.3, 0.2] });
    case "skeleton":
      return humanoid("skeleton", { skin: 0xdedbd0, shirt: 0xc8c5ba, pants: 0xb8b5aa, thin: true, eyes: [0.1, 1.8, 2.2] });
    case "ogre": {
      const m = humanoid("ogre", { skin: 0x8a6a4a, shirt: 0x5a4030, pants: 0x4a3a2a, scale: 2.0, arms: false, eyes: [3, 0.5, 0.1] });
      mk(m.parts.armR, 0.25, 1.4, 0.25, 0x6a4a2a, 0, -0.7, 0.35);
      mk(m.parts.armR, 0.5, 0.6, 0.5, 0x5a3a1a, 0, -1.4, 0.35);
      return m;
    }
    case "spider":
      return spider();
    case "cow":
      return quadruped("cow", { body: 0x5a3a28, head: 0x4a3020, leg: 0x3a2418, patch: 0xe8e4dc, size: 1.2 });
    case "pig":
      return quadruped("pig", { body: 0xf0a8a0, head: 0xf0a8a0, leg: 0xe09890, snout: 0xd88a84, size: 0.95 });
    case "dragon":
      return dragon(variant);
    case "player": {
      const hue = new THREE.Color().setHSL((variant % 360) / 360, 0.6, 0.45).getHex();
      return humanoid("player", { skin: 0xd9a77a, shirt: hue, pants: 0x34344a, hair: 0x3a2814, eyes: [0.1, 0.2, 0.5] });
    }
    case "fb":
      return projectile("fb", variant);
    case "arrow":
      return projectile("arrow", 0);
  }
}

export function animateModel(m: Model, t: number, speed: number, atk: number, extra = 0) {
  const p = m.parts;
  switch (m.kind) {
    case "zombie":
    case "skeleton":
    case "ogre":
    case "player": {
      const sw = Math.sin(t * 8) * Math.min(1, speed / 3) * 0.9;
      p.legL.rotation.x = sw;
      p.legR.rotation.x = -sw;
      if (m.kind === "zombie") {
        p.armL.rotation.x = -1.35 + Math.sin(t * 3) * 0.08 - atk * 0.8;
        p.armR.rotation.x = -1.35 - Math.sin(t * 3) * 0.08 - atk * 0.8;
      } else if (m.kind === "ogre") {
        p.armL.rotation.x = -sw * 0.7;
        p.armR.rotation.x = sw * 0.7 - atk * 2.4;
      } else if (m.kind === "skeleton") {
        p.armL.rotation.x = -1.5;
        p.armR.rotation.x = -1.5;
        p.armR.rotation.y = 0.2;
      } else {
        p.armL.rotation.x = -sw * 0.8;
        p.armR.rotation.x = sw * 0.8 - atk * 2;
      }
      break;
    }
    case "cow":
    case "pig": {
      const sw = Math.sin(t * 7) * Math.min(1, speed / 1.5) * 0.7;
      p.l0.rotation.x = sw;
      p.l3.rotation.x = sw;
      p.l1.rotation.x = -sw;
      p.l2.rotation.x = -sw;
      break;
    }
    case "spider": {
      for (let i = 0; i < 8; i++) {
        const l = p["leg" + i];
        l.rotation.y = (l.userData.base as number) + Math.sin(t * 12 + i * 1.7) * 0.25 * Math.min(1, speed / 2 + 0.1);
      }
      break;
    }
    case "dragon": {
      // extra: 0 = glide, 1 = flap fast, 2 = walking
      const flap = extra === 2 ? 0.15 : extra === 1 ? 0.9 : 0.5;
      const rate = extra === 1 ? 5 : extra === 2 ? 1.6 : 2.2;
      const a = Math.sin(t * rate) * flap;
      p.wl.rotation.z = a * 0.9 + (extra === 2 ? 0.1 : 0.05);
      p.wr.rotation.z = -(a * 0.9 + (extra === 2 ? 0.1 : 0.05));
      p.wlt.rotation.z = -a * 0.7 - 0.1;
      p.wrt.rotation.z = -(-a * 0.7 - 0.1);
      for (let i = 0; i < 6; i++) p["t" + i].rotation.y = Math.sin(t * 2 - i * 0.6) * 0.22;
      p.jaw.rotation.x = atk * 0.7;
      p.neck.rotation.x = -0.05 + Math.sin(t * 1.5) * 0.03;
      const w = extra === 2 ? Math.sin(t * 5) * Math.min(1, speed / 2) * 0.5 : -0.5;
      p.l0.rotation.x = extra === 2 ? w : -0.7;
      p.l1.rotation.x = extra === 2 ? -w : -0.7;
      p.l2.rotation.x = extra === 2 ? -w : 0.5;
      p.l3.rotation.x = extra === 2 ? w : 0.5;
      break;
    }
    case "fb":
      m.root.rotation.x += 0.2;
      m.root.rotation.y += 0.15;
      break;
    default:
      break;
  }
}

export function makeNameTag(name: string): THREE.Sprite {
  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 64;
  const c = cv.getContext("2d")!;
  c.fillStyle = "rgba(0,0,0,0.5)";
  c.fillRect(0, 8, 256, 48);
  c.fillStyle = "#fff";
  c.font = "bold 32px sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(name.slice(0, 14), 128, 33);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(1.6, 0.4, 1);
  s.renderOrder = 50;
  return s;
}
