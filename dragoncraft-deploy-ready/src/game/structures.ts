import { B } from "./blocks";
import { hash3, mulberry32 } from "./noise";
import { SEA, Terrain } from "./terrain";

export type StructType = "tower" | "castle" | "village" | "lair" | "wizard" | "ruins" | "crypt" | "bones" | "camp";

export interface Structure {
  type: StructType;
  x: number;
  z: number;
  gy: number;
  seed: number;
  variant: number; // dragon element for lairs
  key: string;
}

export const STRUCT_NAMES: Record<StructType, string> = {
  tower: "Tháp cổ",
  castle: "Lâu đài",
  village: "Ngôi làng",
  lair: "Hang rồng",
  wizard: "Tháp pháp sư",
  ruins: "Tàn tích cổ",
  crypt: "Hầm mộ",
  bones: "Bộ xương rồng khổng lồ",
  camp: "Trại hoang",
};

export const CELL = 80;
export const STRUCT_R = 30;

export interface Placer {
  cx0: number;
  cz0: number;
  set(x: number, y: number, z: number, b: number): void;
  setIfAir(x: number, y: number, z: number, b: number): void;
  ground(x: number, z: number): number;
}

export class Structures {
  terrain: Terrain;
  seed: number;
  cache = new Map<string, Structure | null>();
  constructor(terrain: Terrain) {
    this.terrain = terrain;
    this.seed = terrain.seed;
  }

  at(rx: number, rz: number): Structure | null {
    const key = rx + "," + rz;
    const c = this.cache.get(key);
    if (c !== undefined) return c;
    const seed = this.seed;
    let res: Structure | null = null;
    if (hash3(seed, rx, rz, 11) < 0.66) {
      const x = rx * CELL + 18 + Math.floor(hash3(seed, rx, rz, 12) * (CELL - 36));
      const z = rz * CELL + 18 + Math.floor(hash3(seed, rx, rz, 13) * (CELL - 36));
      const gy = this.terrain.height(x, z);
      if (gy > SEA + 2) {
        const biome = this.terrain.biome(x, z, gy);
        const r = hash3(seed, rx, rz, 14);
        let type: StructType;
        if (gy >= 52) type = r < 0.6 ? "lair" : r < 0.8 ? "wizard" : "ruins";
        else if (biome === "desert" && r < 0.3) type = "bones";
        else if (r < 0.17) type = "tower";
        else if (r < 0.3) type = "castle";
        else if (r < 0.5) type = "village";
        else if (r < 0.6) type = "wizard";
        else if (r < 0.72) type = "ruins";
        else if (r < 0.82) type = "crypt";
        else if (r < 0.9) type = "bones";
        else if (r < 0.95) type = "lair";
        else type = "camp";
        let variant = Math.floor(hash3(seed, rx, rz, 15) * 3);
        if (type === "lair" && biome === "snow") variant = 1;
        res = { type, x, z, gy, seed: Math.floor(hash3(seed, rx, rz, 16) * 1e9), variant, key };
      }
    }
    this.cache.set(key, res);
    return res;
  }

  /** all structures whose centre is within `r` blocks of (x,z) */
  near(x: number, z: number, r: number): Structure[] {
    const out: Structure[] = [];
    const r0 = Math.floor((x - r) / CELL);
    const r1 = Math.floor((x + r) / CELL);
    const q0 = Math.floor((z - r) / CELL);
    const q1 = Math.floor((z + r) / CELL);
    for (let a = r0; a <= r1; a++) {
      for (let b = q0; b <= q1; b++) {
        const s = this.at(a, b);
        if (s && Math.hypot(s.x - x, s.z - z) <= r) out.push(s);
      }
    }
    return out;
  }

  /** place all structures that overlap the chunk */
  place(p: Placer) {
    const x0 = p.cx0 - STRUCT_R;
    const x1 = p.cx0 + 16 + STRUCT_R;
    const z0 = p.cz0 - STRUCT_R;
    const z1 = p.cz0 + 16 + STRUCT_R;
    for (let a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++) {
      for (let b = Math.floor(z0 / CELL); b <= Math.floor(z1 / CELL); b++) {
        const s = this.at(a, b);
        if (!s) continue;
        if (s.x < x0 || s.x > x1 || s.z < z0 || s.z > z1) continue;
        build(p, s);
      }
    }
  }
}

// ---------------------------------------------------------------- helpers
const inC = (p: Placer, x: number, z: number) => x >= p.cx0 && x < p.cx0 + 16 && z >= p.cz0 && z < p.cz0 + 16;

function box(p: Placer, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, b: number) {
  const xa = Math.max(Math.min(x0, x1), p.cx0);
  const xb = Math.min(Math.max(x0, x1), p.cx0 + 15);
  const za = Math.max(Math.min(z0, z1), p.cz0);
  const zb = Math.min(Math.max(z0, z1), p.cz0 + 15);
  const ya = Math.min(y0, y1);
  const yb = Math.max(y0, y1);
  for (let x = xa; x <= xb; x++) for (let z = za; z <= zb; z++) for (let y = ya; y <= yb; y++) p.set(x, y, z, b);
}

function platform(p: Placer, x0: number, z0: number, x1: number, z1: number, gy: number, fill: number, clear: number) {
  const xa = Math.max(x0, p.cx0);
  const xb = Math.min(x1, p.cx0 + 15);
  const za = Math.max(z0, p.cz0);
  const zb = Math.min(z1, p.cz0 + 15);
  for (let x = xa; x <= xb; x++) {
    for (let z = za; z <= zb; z++) {
      const th = p.ground(x, z);
      for (let y = Math.min(th, gy) - 0; y <= gy; y++) if (y > th - 1 || th < gy) p.set(x, y, z, fill);
      const top = Math.max(gy + clear, th + 2);
      for (let y = gy + 1; y <= top; y++) p.set(x, y, z, B.AIR);
    }
  }
}

function build(p: Placer, s: Structure) {
  switch (s.type) {
    case "tower": return tower(p, s);
    case "castle": return castle(p, s);
    case "village": return village(p, s);
    case "lair": return lair(p, s);
    case "wizard": return wizard(p, s);
    case "ruins": return ruins(p, s);
    case "crypt": return crypt(p, s);
    case "bones": return bones(p, s);
    case "camp": return camp(p, s);
  }
}

// ---------------------------------------------------------------- tower
function tower(p: Placer, s: Structure) {
  const rnd = mulberry32(s.seed);
  const R = 5;
  const height = 26 + Math.floor(rnd() * 14);
  const ruined = rnd() < 0.4;
  const cutH = ruined ? Math.floor(height * (0.45 + rnd() * 0.3)) : height;
  const { x: sx, z: sz, gy } = s;
  platform(p, sx - R - 2, sz - R - 2, sx + R + 2, sz + R + 2, gy, B.COBBLE, height + 4);
  for (let dx = -R - 1; dx <= R + 1; dx++) {
    for (let dz = -R - 1; dz <= R + 1; dz++) {
      const x = sx + dx;
      const z = sz + dz;
      if (!inC(p, x, z)) continue;
      const d = Math.hypot(dx, dz);
      if (d <= R + 1.2) p.set(x, gy, z, B.BRICK);
      if (d > R - 1.3 && d <= R + 0.4) {
        for (let y = 1; y <= cutH; y++) {
          const rr = hash3(s.seed, x, y, z);
          if (ruined && y > cutH * 0.55 && rr < ((y - cutH * 0.55) / (cutH * 0.45)) * 0.7) continue;
          // windows
          const axis = (dx === 0 && Math.abs(dz) >= R - 1) || (dz === 0 && Math.abs(dx) >= R - 1);
          if (axis && y % 6 === 3 && y > 3 && y < cutH - 1) continue;
          if (axis && y % 6 === 4 && y > 3 && y < cutH - 1) continue;
          p.set(x, gy + y, z, rr < 0.2 ? B.MOSSY : B.BRICK);
        }
      }
    }
  }
  // entrance
  box(p, sx - 1, gy + 1, sz + R - 2, sx + 1, gy + 3, sz + R + 1, B.AIR);
  // lanterns
  for (let y = 5; y < cutH; y += 6) {
    for (const [lx, lz] of [[3, 2], [-3, -2], [-2, 3], [2, -3]]) p.set(sx + lx, gy + y, sz + lz, B.LANTERN);
  }
  // spiral stairs
  const top = ruined ? cutH : height;
  for (let y = 1; y <= top; y++) {
    const th = y * 0.5;
    for (const rad of [2.2, 3.1]) {
      p.set(sx + Math.round(Math.cos(th) * rad), gy + y, sz + Math.round(Math.sin(th) * rad), B.COBBLE);
    }
  }
  if (!ruined) {
    for (let dx = -R - 1; dx <= R + 1; dx++) {
      for (let dz = -R - 1; dz <= R + 1; dz++) {
        const d = Math.hypot(dx, dz);
        const x = sx + dx;
        const z = sz + dz;
        if (!inC(p, x, z) || d > R + 1.2) continue;
        p.set(x, gy + height, z, B.BRICK);
        if (d > R + 0.2 && ((dx + dz) & 1) === 0) {
          p.set(x, gy + height + 1, z, B.BRICK);
          p.set(x, gy + height + 2, z, B.MOSSY);
        } else if (d > R + 0.2) p.set(x, gy + height + 1, z, B.AIR);
      }
    }
    for (let y = height - 3; y <= height - 1; y++) {
      const th = y * 0.5;
      for (const rad of [2.2, 3.1]) p.set(sx + Math.round(Math.cos(th) * rad), gy + height, sz + Math.round(Math.sin(th) * rad), B.AIR);
    }
    for (let y = height - 3; y <= height; y++) {
      const th = y * 0.5;
      for (const rad of [2.2, 3.1]) p.set(sx + Math.round(Math.cos(th) * rad), gy + y, sz + Math.round(Math.sin(th) * rad), B.COBBLE);
    }
    p.set(sx, gy + height + 1, sz, B.CHEST);
    p.set(sx + 2, gy + height + 1, sz, B.LANTERN);
    p.set(sx - 2, gy + height + 1, sz, B.LANTERN);
    p.set(sx, gy + 1, sz - R + 1, B.CHEST);
  } else {
    p.set(sx - 3, gy + 1, sz, B.CHEST);
  }
}

// ---------------------------------------------------------------- castle
function castle(p: Placer, s: Structure) {
  const rnd = mulberry32(s.seed);
  const W = 11;
  const wallH = 9;
  const ruined = rnd() < 0.35;
  const { x: sx, z: sz, gy } = s;
  platform(p, sx - W - 4, sz - W - 4, sx + W + 4, sz + W + 4, gy, B.COBBLE, 24);
  box(p, sx - W, gy, sz - W, sx + W, gy, sz + W, B.GRAVEL);
  for (let dx = -W; dx <= W; dx++) {
    for (let dz = -W; dz <= W; dz++) {
      const m = Math.max(Math.abs(dx), Math.abs(dz));
      if (m < W - 1) continue;
      const x = sx + dx;
      const z = sz + dz;
      if (!inC(p, x, z)) continue;
      for (let y = 1; y <= wallH; y++) {
        if (dz >= W - 1 && Math.abs(dx) <= 2 && y <= 6) continue;
        const rr = hash3(s.seed, x, y, z);
        if (ruined && y > wallH - 5 && rr < 0.3) continue;
        if (m === W && y === 5 && (dx % 5 === 0 || dz % 5 === 0) && m === W) { p.set(x, gy + y, z, B.AIR); continue; }
        p.set(x, gy + y, z, rr < 0.18 ? B.MOSSY : B.BRICK);
      }
      if (m === W && ((dx + dz) & 1) === 0 && !(ruined && hash3(s.seed, x, 99, z) < 0.4)) p.set(x, gy + wallH + 1, z, B.BRICK);
    }
  }
  // gate banners
  for (const bx of [-3, 3]) for (let y = 3; y <= 6; y++) p.set(sx + bx, gy + y, sz + W + 1, B.RED);
  // corner towers
  for (const ox of [-1, 1]) {
    for (const oz of [-1, 1]) {
      const cx = sx + ox * W;
      const cz = sz + oz * W;
      for (let dx = -3; dx <= 3; dx++) {
        for (let dz = -3; dz <= 3; dz++) {
          const m = Math.max(Math.abs(dx), Math.abs(dz));
          const x = cx + dx;
          const z = cz + dz;
          if (!inC(p, x, z)) continue;
          const th = ruined && hash3(s.seed, cx, cz, 5) < 0.5 ? 11 : 16;
          if (m === 3) {
            for (let y = 0; y <= th; y++) p.set(x, gy + y, z, hash3(s.seed, x, y, z) < 0.2 ? B.MOSSY : B.DARKBRICK);
            if (((dx + dz) & 1) === 0) p.set(x, gy + th + 1, z, B.DARKBRICK);
          } else {
            p.set(x, gy + th - 1, z, B.PLANKS);
            for (let y = 1; y <= th - 2; y++) p.set(x, gy + y, z, B.AIR);
          }
        }
      }
      p.set(cx, gy + 15, cz, B.LANTERN);
    }
  }
  // inner stair on west wall
  for (let k = 1; k <= wallH; k++) {
    p.set(sx - W + 2, gy + k, sz - 9 + k, B.COBBLE);
    for (let y = 0; y < k; y++) p.set(sx - W + 2, gy + y, sz - 9 + k, B.COBBLE);
  }
  // keep
  const K = 4;
  const keepH = 16;
  for (let dx = -K; dx <= K; dx++) {
    for (let dz = -K; dz <= K; dz++) {
      const m = Math.max(Math.abs(dx), Math.abs(dz));
      const x = sx + dx;
      const z = sz + dz;
      if (!inC(p, x, z)) continue;
      if (m === K) {
        for (let y = 1; y <= keepH; y++) {
          if (dz === K && Math.abs(dx) <= 1 && y <= 3) continue;
          if ((dx === 0 || dz === 0) && (y === 8 || y === 9 || y === 13 || y === 14) && !(dz === K && dx === 0 && false)) { p.set(x, gy + y, z, B.GLASS); continue; }
          p.set(x, gy + y, z, hash3(s.seed, x, y, z) < 0.15 ? B.MOSSY : B.BRICK);
        }
        if (((dx + dz) & 1) === 0) p.set(x, gy + keepH + 1, z, B.BRICK);
      } else {
        for (let y = 1; y < keepH; y++) p.set(x, gy + y, z, B.AIR);
        p.set(x, gy, z, B.PLANKS);
        p.set(x, gy + 6, z, B.PLANKS);
        p.set(x, gy + 11, z, B.PLANKS);
        p.set(x, gy + keepH, z, B.BRICK);
      }
    }
  }
  // flights
  for (let k = 1; k <= 6; k++) p.set(sx - 3 + (k - 1), gy + k, sz - 3, B.COBBLE);
  for (let k = 1; k <= 5; k++) for (let y = 1; y < k; y++) p.set(sx - 3 + (k - 1), gy + y, sz - 3, B.COBBLE);
  for (const x of [-1, 0, 1]) p.set(sx + x, gy + 6, sz - 3, B.AIR);
  for (let k = 7; k <= 11; k++) p.set(sx + 3 - (k - 7), gy + k, sz + 3, B.COBBLE);
  for (let k = 7; k <= 10; k++) for (let y = 7; y < k; y++) p.set(sx + 3 - (k - 7), gy + y, sz + 3, B.COBBLE);
  for (const x of [0, 1, 2]) p.set(sx + x, gy + 11, sz + 3, B.AIR);
  for (let k = 12; k <= 16; k++) p.set(sx - 3, gy + k, sz + 3 - (k - 12), B.COBBLE);
  for (let k = 12; k <= 15; k++) for (let y = 12; y < k; y++) p.set(sx - 3, gy + y, sz + 3 - (k - 12), B.COBBLE);
  for (const z of [0, 1, 2]) p.set(sx - 3, gy + 16, sz + z, B.AIR);
  p.set(sx + 3, gy + 7, sz - 3, B.CHEST);
  p.set(sx + 3, gy + 12, sz - 3, B.CHEST);
  p.set(sx, gy + 17, sz, B.CHEST);
  p.set(sx + 3, gy + 1, sz + 3, B.LANTERN);
  p.set(sx - 3, gy + 7, sz + 3, B.LANTERN);
  p.set(sx - 3, gy + 12, sz - 3, B.LANTERN);
  p.set(sx, gy + 17 + 1, sz, B.LANTERN);
  // courtyard details
  for (const [lx, lz] of [[-6, 6], [6, 6], [-6, -6], [6, -6]]) {
    for (let y = 1; y <= 3; y++) p.set(sx + lx, gy + y, sz + lz, B.LOG);
    p.set(sx + lx, gy + 4, sz + lz, B.LANTERN);
  }
}

// ---------------------------------------------------------------- village
function house(p: Placer, s: Structure, hx: number, hz: number, door: number, big: boolean, idx: number) {
  const hw = big ? 3 : 2;
  const hd = 2;
  let gyh = p.ground(hx, hz);
  if (Math.abs(gyh - s.gy) > 6) gyh = s.gy;
  platform(p, hx - hw - 1, hz - hd - 1, hx + hw + 1, hz + hd + 1, gyh, B.COBBLE, 10);
  for (let dx = -hw; dx <= hw; dx++) {
    for (let dz = -hd; dz <= hd; dz++) {
      const x = hx + dx;
      const z = hz + dz;
      if (!inC(p, x, z)) continue;
      p.set(x, gyh, z, B.PLANKS);
      const edge = Math.abs(dx) === hw || Math.abs(dz) === hd;
      if (!edge) continue;
      const corner = Math.abs(dx) === hw && Math.abs(dz) === hd;
      for (let y = 1; y <= 3; y++) {
        let b: number = corner ? B.LOG : B.PLANKS;
        if (!corner && y === 2 && (dx === 0 || dz === 0)) b = B.GLASS;
        const isDoor =
          y <= 2 &&
          ((door === 0 && dx === hw && dz === 0) || (door === 1 && dx === -hw && dz === 0) || (door === 2 && dz === hd && dx === 0) || (door === 3 && dz === -hd && dx === 0));
        if (isDoor) b = B.AIR;
        if (hash3(s.seed, x, y, z) < 0.04 && y > 1) b = B.AIR;
        p.set(x, gyh + y, z, b);
      }
    }
  }
  // gable roof along x
  for (let dz = -hd - 1; dz <= hd + 1; dz++) {
    const lvl = hd + 1 - Math.abs(dz);
    for (let dx = -hw - 1; dx <= hw + 1; dx++) {
      const x = hx + dx;
      const z = hz + dz;
      if (!inC(p, x, z)) continue;
      p.set(x, gyh + 3 + lvl, z, B.ROOF);
      if (Math.abs(dx) === hw && Math.abs(dz) < hd) for (let y = 4; y < 3 + lvl; y++) p.set(x, gyh + y, z, B.PLANKS);
    }
  }
  p.set(hx - hw + 1, gyh + 1, hz - hd + 1, B.TABLE);
  p.set(hx + hw - 1, gyh + 1, hz - hd + 1, B.LANTERN);
  if (idx % 2 === 0) p.set(hx - hw + 1, gyh + 1, hz + hd - 1, B.CHEST);
  else p.set(hx - hw + 1, gyh + 1, hz + hd - 1, B.RED);
}

function village(p: Placer, s: Structure) {
  const rnd = mulberry32(s.seed);
  const { x: sx, z: sz, gy } = s;
  const n = 4 + Math.floor(rnd() * 3);
  const pos: { x: number; z: number; door: number; big: boolean }[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.5;
    const r = 11 + rnd() * 6;
    const hx = Math.round(sx + Math.cos(a) * r);
    const hz = Math.round(sz + Math.sin(a) * r);
    const dx = sx - hx;
    const dz = sz - hz;
    const door = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 0 : 1) : dz > 0 ? 2 : 3;
    pos.push({ x: hx, z: hz, door, big: rnd() < 0.5 });
  }
  // plaza + well
  platform(p, sx - 3, sz - 3, sx + 3, sz + 3, gy, B.GRAVEL, 6);
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const x = sx + dx;
      const z = sz + dz;
      if (!inC(p, x, z)) continue;
      if (dx === 0 && dz === 0) {
        p.set(x, gy - 1, z, B.COBBLE);
        p.set(x, gy, z, B.WATER);
      } else {
        p.set(x, gy, z, B.COBBLE);
        p.set(x, gy + 1, z, B.COBBLE);
      }
    }
  }
  for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    p.set(sx + lx, gy + 2, sz + lz, B.LOG);
    p.set(sx + lx, gy + 3, sz + lz, B.LOG);
  }
  box(p, sx - 1, gy + 4, sz - 1, sx + 1, gy + 4, sz + 1, B.ROOF);
  p.set(sx, gy + 3, sz, B.LANTERN);
  // paths
  for (const h of pos) {
    const len = Math.max(Math.abs(h.x - sx), Math.abs(h.z - sz));
    for (let i = 0; i <= len; i++) {
      const x = Math.round(sx + ((h.x - sx) * i) / len);
      const z = Math.round(sz + ((h.z - sz) * i) / len);
      for (const [ox, oz] of [[0, 0], [1, 0]]) {
        if (!inC(p, x + ox, z + oz)) continue;
        const g = p.ground(x + ox, z + oz);
        if (g > SEA) {
          p.set(x + ox, g, z + oz, B.GRAVEL);
          for (let y = g + 1; y <= g + 3; y++) p.set(x + ox, y, z + oz, B.AIR);
        }
      }
    }
  }
  pos.forEach((h, i) => house(p, s, h.x, h.z, h.door, h.big, i));
}

// ---------------------------------------------------------------- dragon lair
function lair(p: Placer, s: Structure) {
  const R = 11;
  const v = s.variant;
  const { x: sx, z: sz, gy } = s;
  const floorB = v === 0 ? B.OBSIDIAN : v === 1 ? B.ICE : B.DARKBRICK;
  const floorB2 = v === 0 ? B.COBBLE : v === 1 ? B.SNOW : B.COBBLE;
  for (let dx = -R - 3; dx <= R + 3; dx++) {
    for (let dz = -R - 3; dz <= R + 3; dz++) {
      const x = sx + dx;
      const z = sz + dz;
      if (!inC(p, x, z)) continue;
      const d = Math.hypot(dx, dz);
      const th = p.ground(x, z);
      if (d <= R) {
        const depth = Math.round((1 - d / R) * 4);
        const fy = gy - depth;
        for (let y = fy + 1; y <= Math.max(gy + 10, th + 2); y++) p.set(x, y, z, B.AIR);
        for (let y = th; y < fy; y++) p.set(x, y, z, B.STONE);
        const rr = hash3(s.seed, x, 3, z);
        p.set(x, fy, z, rr < 0.3 ? floorB2 : floorB);
        if (d > 4.5 && d < 9.5 && rr > 0.95) p.set(x, fy + 1, z, B.BONE);
        if (d > 4.5 && d < 9.5 && rr > 0.985) { p.set(x, fy + 1, z, B.BONE); p.set(x, fy + 2, z, B.BONE); p.set(x, fy + 3, z, B.BONE); }
        if (v === 0 && Math.hypot(dx - 6, dz - 6) < 2.3) { p.set(x, fy, z, B.LAVA); p.set(x, fy - 1, z, B.OBSIDIAN); }
        if (v === 0 && Math.hypot(dx + 6, dz + 6) < 2.3) { p.set(x, fy, z, B.LAVA); p.set(x, fy - 1, z, B.OBSIDIAN); }
        if (v === 2 && rr > 0.97) p.set(x, fy, z, B.GLOW);
        if (v === 1 && rr > 0.97) p.set(x, fy + 1, z, B.CRYSTAL);
      } else {
        const hgt = 1 + Math.floor(hash3(s.seed, x, 7, z) * 5);
        for (let y = 1; y <= hgt; y++) p.set(x, gy + y, z, hash3(s.seed, x, y, z) < 0.3 ? B.COBBLE : B.STONE);
      }
    }
  }
  // pedestal + egg + treasure
  const fy = gy - 4;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) p.set(sx + dx, fy + 1, sz + dz, v === 1 ? B.ICE : B.OBSIDIAN);
  p.set(sx, fy + 2, sz, B.CRYSTAL);
  p.set(sx, fy + 3, sz, B.CRYSTAL);
  p.set(sx + 3, fy + 1, sz, B.CHEST);
  p.set(sx - 3, fy + 1, sz, B.CHEST);
  p.set(sx, fy + 1, sz + 3, B.CHEST);
  // rib arches
  for (const off of [-5, 0, 5]) {
    for (let t = 0; t <= 8; t++) {
      const a = (t / 8) * (Math.PI / 2);
      const x = Math.round(8 * Math.cos(a));
      const y = Math.round(7 * Math.sin(a));
      for (const sgn of [-1, 1]) {
        const xx = sx + sgn * x;
        const zz = sz + off;
        if (inC(p, xx, zz)) p.set(xx, gy - 1 + y + 1, zz, B.BONE);
      }
    }
  }
}

// ---------------------------------------------------------------- wizard tower
function wizard(p: Placer, s: Structure) {
  const rnd = mulberry32(s.seed);
  const { x: sx, z: sz, gy } = s;
  const height = 30 + Math.floor(rnd() * 8);
  platform(p, sx - 5, sz - 5, sx + 5, sz + 5, gy, B.DARKBRICK, height + 14);
  const ring: [number, number][] = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  for (let dx = -3; dx <= 3; dx++) {
    for (let dz = -3; dz <= 3; dz++) {
      const x = sx + dx;
      const z = sz + dz;
      if (!inC(p, x, z)) continue;
      const m = Math.max(Math.abs(dx), Math.abs(dz));
      if (m <= 2) p.set(x, gy, z, B.DARKBRICK);
      if (m === 3) p.set(x, gy, z, B.COBBLE);
      if (m === 2) {
        for (let y = 1; y <= height; y++) {
          const rr = hash3(s.seed, x, y, z);
          const corner = Math.abs(dx) === 2 && Math.abs(dz) === 2;
          let b: number = rr < 0.08 ? B.CRYSTAL : B.DARKBRICK;
          if (corner && y % 4 === 0) b = B.OBSIDIAN;
          if (!corner && y % 7 === 4 && (dx === 0 || dz === 0)) b = B.GLASS;
          p.set(x, gy + y, z, b);
        }
      }
    }
  }
  p.set(sx, gy + 1, sz + 2, B.AIR);
  p.set(sx, gy + 2, sz + 2, B.AIR);
  for (let k = 1; k <= height; k++) {
    const [rx, rz] = ring[(k - 1) % 8];
    p.set(sx + rx, gy + k, sz + rz, B.COBBLE);
    if (k % 8 === 4) p.set(sx, gy + k + 1, sz, B.AIR);
  }
  for (let k = 8; k <= height; k += 8) p.set(sx, gy + k, sz, B.GLOW);
  // top platform
  for (let dx = -3; dx <= 3; dx++) {
    for (let dz = -3; dz <= 3; dz++) {
      const x = sx + dx;
      const z = sz + dz;
      if (!inC(p, x, z)) continue;
      p.set(x, gy + height, z, B.DARKBRICK);
    }
  }
  for (let y = height - 3; y <= height - 1; y++) {
    const [rx, rz] = ring[(y - 1) % 8];
    p.set(sx + rx, gy + height, sz + rz, B.AIR);
  }
  for (let y = height - 3; y <= height; y++) {
    const [rx, rz] = ring[(y - 1) % 8];
    p.set(sx + rx, gy + y, sz + rz, B.COBBLE);
  }
  p.set(sx, gy + height, sz, B.DARKBRICK);
  for (const [cx, cz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) for (let y = 1; y <= 5; y++) p.set(sx + cx, gy + height + y, sz + cz, B.OBSIDIAN);
  for (let l = 0; l < 4; l++) {
    const h = 3 - l;
    for (let dx = -h; dx <= h; dx++) for (let dz = -h; dz <= h; dz++) p.set(sx + dx, gy + height + 6 + l, sz + dz, l === 3 ? B.CRYSTAL : B.DARKBRICK);
  }
  p.set(sx, gy + height + 10, sz, B.CRYSTAL);
  p.set(sx, gy + height + 11, sz, B.GLOW);
  p.set(sx + 1, gy + height + 1, sz + 1, B.CHEST);
  p.set(sx - 1, gy + height + 1, sz - 1, B.CHEST);
  p.set(sx, gy + height + 1, sz, B.LANTERN);
}

// ---------------------------------------------------------------- ruins
function ruins(p: Placer, s: Structure) {
  const { x: sx, z: sz, gy } = s;
  platform(p, sx - 10, sz - 10, sx + 10, sz + 10, gy, B.MOSSY, 9);
  for (let dx = -10; dx <= 10; dx++) {
    for (let dz = -10; dz <= 10; dz++) {
      const x = sx + dx;
      const z = sz + dz;
      if (!inC(p, x, z)) continue;
      const d = Math.hypot(dx, dz);
      const rr = hash3(s.seed, x, 1, z);
      if (rr < 0.35) p.set(x, gy, z, B.GRAVEL);
      else if (rr < 0.6) p.set(x, gy, z, B.COBBLE);
      if (d > 8 && d <= 9.3 && rr > 0.28) {
        const h = Math.floor(hash3(s.seed, x, 2, z) * 6);
        for (let y = 1; y <= h; y++) p.set(x, gy + y, z, hash3(s.seed, x, y, z) < 0.4 ? B.MOSSY : B.BRICK);
      }
    }
  }
  for (const [px, pz] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) {
    const h = 3 + Math.floor(hash3(s.seed, px, 3, pz) * 5);
    for (let y = 1; y <= h; y++) p.set(sx + px, gy + y, sz + pz, y === h ? B.MOSSY : B.BRICK);
  }
  box(p, sx - 1, gy + 1, sz - 1, sx + 1, gy + 1, sz + 1, B.BRICK);
  p.set(sx, gy + 2, sz, B.CHEST);
  p.set(sx + 1, gy + 2, sz + 1, B.LANTERN);
  p.set(sx - 1, gy + 2, sz - 1, B.GLOW);
}

// ---------------------------------------------------------------- crypt
function crypt(p: Placer, s: Structure) {
  const { x: sx, z: sz, gy } = s;
  platform(p, sx - 3, sz - 3, sx + 3, sz + 3, gy, B.COBBLE, 7);
  for (const sgn of [-1, 1]) for (let y = 1; y <= 4; y++) p.set(sx + sgn * 2, gy + y, sz - 1, B.DARKBRICK);
  box(p, sx - 2, gy + 5, sz - 1, sx + 2, gy + 5, sz - 1, B.DARKBRICK);
  p.set(sx - 2, gy + 5, sz - 2, B.LANTERN);
  p.set(sx + 2, gy + 5, sz - 2, B.LANTERN);
  for (let i = 0; i <= 15; i++) {
    for (let dx = -1; dx <= 1; dx++) {
      const x = sx + dx;
      const z = sz + i;
      if (!inC(p, x, z)) continue;
      const y = gy - i;
      p.set(x, y, z, B.COBBLE);
      for (let k = 1; k <= 3; k++) p.set(x, y + k, z, B.AIR);
      if (i > 2) {
        p.set(sx - 2, y + 1, z, B.MOSSY);
        p.set(sx - 2, y + 2, z, B.MOSSY);
        p.set(sx + 2, y + 1, z, B.MOSSY);
        p.set(sx + 2, y + 2, z, B.MOSSY);
      }
    }
    if (i % 5 === 2) p.set(sx, gy - i + 3, sz + i, B.LANTERN);
  }
  const fy = gy - 16;
  const z0 = sz + 16;
  const z1 = sz + 28;
  for (let dx = -6; dx <= 6; dx++) {
    for (let z = z0; z <= z1; z++) {
      const x = sx + dx;
      if (!inC(p, x, z)) continue;
      const wall = Math.abs(dx) === 6 || z === z1 || z === z0 - 0 && false;
      for (let y = 0; y <= 7; y++) {
        if (y === 0) { p.set(x, fy, z, hash3(s.seed, x, 0, z) < 0.3 ? B.MOSSY : B.DARKBRICK); continue; }
        if (wall || y === 7) p.set(x, fy + y, z, hash3(s.seed, x, y, z) < 0.2 ? B.MOSSY : B.DARKBRICK);
        else p.set(x, fy + y, z, B.AIR);
      }
    }
  }
  for (const cx of [-4, 4]) for (const cz of [19, 24]) for (let y = 1; y <= 6; y++) p.set(sx + cx, fy + y, sz + cz, B.BRICK);
  for (const cx of [-4, 4]) for (let z = 20; z <= 23; z++) p.set(sx + cx, fy + 1, sz + z, B.BONE);
  p.set(sx - 5, fy + 1, z1 - 1, B.CHEST);
  p.set(sx + 5, fy + 1, z1 - 1, B.CHEST);
  p.set(sx, fy + 1, z1 - 1, B.CHEST);
  p.set(sx - 4, fy + 4, sz + 19, B.LANTERN);
  p.set(sx + 4, fy + 4, sz + 24, B.LANTERN);
}

// ---------------------------------------------------------------- bones
function bones(p: Placer, s: Structure) {
  const { x: sx, z: sz, gy } = s;
  for (let i = -12; i <= 14; i++) {
    let y = gy + 5;
    if (i > 8) y -= i - 8;
    if (i < -10) y -= 1;
    p.set(sx, y, sz + i, B.BONE);
    if (i % 3 === 0 && Math.abs(i) < 9) {
      for (let t = 0; t <= 5; t++) {
        const a = (t / 5) * (Math.PI / 2);
        const x = Math.round(4 * Math.cos(a));
        const yy = gy + 1 + Math.round(4 * Math.sin(a));
        p.set(sx + x, yy, sz + i, B.BONE);
        p.set(sx - x, yy, sz + i, B.BONE);
      }
    }
  }
  for (const [lx, lz] of [[-3, -8], [3, -8], [-3, 6], [3, 6]]) for (let y = 1; y <= 4; y++) p.set(sx + lx, gy + y, sz + lz, B.BONE);
  for (let dx = -2; dx <= 2; dx++) {
    for (let dy = 0; dy <= 2; dy++) {
      for (let dz = -16; dz <= -13; dz++) {
        const hole = dy === 1 && (Math.abs(dx) === 1) && dz === -13;
        p.set(sx + dx, gy + 4 + dy, sz + dz, hole ? B.AIR : B.BONE);
      }
    }
  }
}

// ---------------------------------------------------------------- camp
function camp(p: Placer, s: Structure) {
  const { x: sx, z: sz, gy } = s;
  platform(p, sx - 8, sz - 7, sx + 8, sz + 7, gy, B.DIRT, 6);
  for (const ox of [-5, 5]) {
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        const h = 2 - Math.abs(dx);
        p.set(sx + ox + dx, gy + 1 + h, sz + dz, hash3(s.seed, ox, dx, dz) < 0.5 ? B.RED : B.PLANKS);
      }
    }
  }
  p.set(sx - 5, gy + 1, sz, B.CHEST);
  p.set(sx - 5, gy + 1, sz + 1, B.LANTERN);
  p.set(sx, gy, sz, B.COBBLE);
  p.set(sx, gy + 1, sz, B.LANTERN);
  for (const [a, b] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) p.set(sx + a, gy + 1, sz + b, B.LOG);
  p.set(sx + 5, gy + 1, sz, B.CHEST);
}
