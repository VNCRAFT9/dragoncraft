import * as THREE from "three";
import { B, BLOCKS, tileUV } from "./blocks";
import { hash3 } from "./noise";
import { CS, H } from "./terrain";
import { Chunk, World, idx } from "./world";

interface FaceDef {
  n: [number, number, number];
  v: [number, number, number][];
  s1: [number, number, number][];
  s2: [number, number, number][];
  sc: [number, number, number][];
}

const RAW: { n: [number, number, number]; v: [number, number, number][] }[] = [
  { n: [1, 0, 0], v: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { n: [-1, 0, 0], v: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { n: [0, 1, 0], v: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { n: [0, -1, 0], v: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { n: [0, 0, 1], v: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { n: [0, 0, -1], v: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];

const FACES: FaceDef[] = RAW.map((r) => {
  const axes = [0, 1, 2].filter((a) => r.n[a] === 0);
  const s1: [number, number, number][] = [];
  const s2: [number, number, number][] = [];
  const sc: [number, number, number][] = [];
  for (const v of r.v) {
    const a = axes[0];
    const b = axes[1];
    const da = v[a] * 2 - 1;
    const db = v[b] * 2 - 1;
    const o1: [number, number, number] = [r.n[0], r.n[1], r.n[2]];
    const o2: [number, number, number] = [r.n[0], r.n[1], r.n[2]];
    o1[a] += da;
    o2[b] += db;
    const oc: [number, number, number] = [o1[0] + o2[0] - r.n[0], o1[1] + o2[1] - r.n[1], o1[2] + o2[2] - r.n[2]];
    s1.push(o1);
    s2.push(o2);
    sc.push(oc);
  }
  return { n: r.n, v: r.v, s1, s2, sc };
});

const AO = [0.42, 0.62, 0.8, 1.0];
const QUV: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]];

export interface ChunkGeo {
  solid: THREE.BufferGeometry | null;
  water: THREE.BufferGeometry | null;
}

export function buildChunk(world: World, ch: Chunk): ChunkGeo {
  const x0 = ch.cx * CS;
  const z0 = ch.cz * CS;
  const data = ch.data;
  const get = (x: number, y: number, z: number): number => {
    if (y < 0) return B.STONE;
    if (y >= H) return B.AIR;
    const lx = x - x0;
    const lz = z - z0;
    if (lx >= 0 && lx < CS && lz >= 0 && lz < CS) return data[idx(lx, y, lz)];
    return world.getBlock(x, y, z);
  };
  const topOf = (x: number, z: number): number => {
    const lx = x - x0;
    const lz = z - z0;
    if (lx >= 0 && lx < CS && lz >= 0 && lz < CS) return ch.top[lx + lz * CS];
    return world.topAt(x, z);
  };
  const sky = (x: number, y: number, z: number): number => {
    const t = topOf(x, z);
    if (t < 0 || y > t) return 1;
    const depth = t - y + 1;
    return 0.05 + 0.95 * Math.exp(-depth * 0.38);
  };
  // lights near this chunk
  const lightsAll = world.lightsNear(ch.cx, ch.cz);
  const lights: number[] = [];
  for (let i = 0; i < lightsAll.length; i += 3) {
    const lx = lightsAll[i];
    const lz = lightsAll[i + 2];
    if (lx > x0 - 8 && lx < x0 + CS + 8 && lz > z0 - 8 && lz < z0 + CS + 8) lights.push(lx + 0.5, lightsAll[i + 1] + 0.5, lz + 0.5);
  }
  const blockLightAt = (px: number, py: number, pz: number): number => {
    let s = 0;
    for (let i = 0; i < lights.length; i += 3) {
      const dx = lights[i] - px;
      const dy = lights[i + 1] - py;
      const dz = lights[i + 2] - pz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < 64) {
        const f = 1 - Math.sqrt(d2) / 8;
        s += f * f * 1.5;
      }
    }
    return Math.min(s, 1.7);
  };

  let maxY = 0;
  for (let i = 0; i < CS * CS; i++) if (ch.top[i] > maxY) maxY = ch.top[i];
  maxY = Math.min(H - 1, Math.max(maxY + 3, 34));

  const pos: number[] = [];
  const nor: number[] = [];
  const uvs: number[] = [];
  const col: number[] = [];
  const bl: number[] = [];
  const ind: number[] = [];
  const wpos: number[] = [];
  const wcol: number[] = [];
  const wind: number[] = [];
  const ao4 = [0, 0, 0, 0];

  for (let y = 0; y <= maxY; y++) {
    for (let lz = 0; lz < CS; lz++) {
      for (let lx = 0; lx < CS; lx++) {
        const b = data[idx(lx, y, lz)];
        if (b === B.AIR) continue;
        const def = BLOCKS[b];
        const x = x0 + lx;
        const z = z0 + lz;
        const isWater = b === B.WATER;
        const above = def.liquid ? get(x, y + 1, z) : 0;
        const lowerTop = def.liquid && above !== b;
        for (let f = 0; f < 6; f++) {
          const F = FACES[f];
          const nx = F.n[0];
          const ny = F.n[1];
          const nz = F.n[2];
          const nb = get(x + nx, y + ny, z + nz);
          if (nb === b) continue;
          if (BLOCKS[nb].opaque) continue;
          if (def.liquid && f === 3 && nb !== B.AIR && BLOCKS[nb].solid) continue;
          const tile = f === 2 ? def.top : f === 3 ? def.bottom : def.side;
          const [u0, v0, u1, v1] = tileUV(tile);
          const base = isWater ? wpos.length / 3 : pos.length / 3;
          const c0Sky = sky(x + nx, y + ny, z + nz);
          let tr = 1;
          let tg = 1;
          let tb = 1;
          if (b === B.GRASS && f === 2) {
            const h = hash3(77, x, 0, z);
            tr = 0.82 + h * 0.25;
            tg = 0.92 + h * 0.15;
            tb = 0.8 + h * 0.2;
          } else if (b === B.LEAVES || b === B.SPRUCE) {
            const h = hash3(78, x, y, z);
            tr = 0.75 + h * 0.4;
            tg = 0.85 + h * 0.3;
            tb = 0.75 + h * 0.3;
          }
          for (let v = 0; v < 4; v++) {
            const vv = F.v[v];
            let px = x + vv[0];
            let py = y + vv[1];
            let pz = z + vv[2];
            if (lowerTop && vv[1] === 1) py = y + 0.88;
            // AO + skylight
            const s1 = F.s1[v];
            const s2 = F.s2[v];
            const sc = F.sc[v];
            const b1 = get(x + s1[0], y + s1[1], z + s1[2]);
            const b2 = get(x + s2[0], y + s2[1], z + s2[2]);
            const bc = get(x + sc[0], y + sc[1], z + sc[2]);
            const o1 = BLOCKS[b1].opaque ? 1 : 0;
            const o2 = BLOCKS[b2].opaque ? 1 : 0;
            const oc = BLOCKS[bc].opaque ? 1 : 0;
            const ao = o1 && o2 ? 0 : 3 - (o1 + o2 + oc);
            ao4[v] = ao;
            let sSum = c0Sky;
            let sN = 1;
            if (!o1) { sSum += sky(x + s1[0], y + s1[1], z + s1[2]); sN++; }
            if (!o2) { sSum += sky(x + s2[0], y + s2[1], z + s2[2]); sN++; }
            if (!(o1 && o2) && !oc) { sSum += sky(x + sc[0], y + sc[1], z + sc[2]); sN++; }
            const light = sSum / sN;
            const shade = isWater ? 1 : AO[ao];
            if (isWater) {
              wpos.push(px, py, pz);
              wcol.push(light, light, light);
            } else {
              pos.push(px, py, pz);
              nor.push(nx, ny, nz);
              const q = QUV[v];
              uvs.push(q[0] ? u1 : u0, q[1] ? v1 : v0);
              const k = shade * light;
              col.push(k * tr, k * tg, k * tb);
              let bv = def.light ? def.light : 0;
              if (!def.light) {
                px = x + 0.5 + nx * 0.6 + (vv[0] - 0.5) * 0.4;
                py = y + 0.5 + ny * 0.6 + (vv[1] - 0.5) * 0.4;
                pz = z + 0.5 + nz * 0.6 + (vv[2] - 0.5) * 0.4;
                if (lights.length) bv = blockLightAt(px, py, pz);
              }
              bl.push(bv);
            }
          }
          const flip = ao4[0] + ao4[2] < ao4[1] + ao4[3] && !isWater;
          const tgt = isWater ? wind : ind;
          if (flip) tgt.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
          else tgt.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
      }
    }
  }

  let solid: THREE.BufferGeometry | null = null;
  if (ind.length) {
    solid = new THREE.BufferGeometry();
    solid.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
    solid.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(nor), 3));
    solid.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(uvs), 2));
    solid.setAttribute("color", new THREE.BufferAttribute(new Float32Array(col), 3));
    solid.setAttribute("blockLight", new THREE.BufferAttribute(new Float32Array(bl), 1));
    solid.setIndex(new THREE.BufferAttribute(new Uint32Array(ind), 1));
    solid.computeBoundingSphere();
  }
  let water: THREE.BufferGeometry | null = null;
  if (wind.length) {
    water = new THREE.BufferGeometry();
    water.setAttribute("position", new THREE.BufferAttribute(new Float32Array(wpos), 3));
    water.setAttribute("color", new THREE.BufferAttribute(new Float32Array(wcol), 3));
    water.setIndex(new THREE.BufferAttribute(new Uint32Array(wind), 1));
    water.computeBoundingSphere();
  }
  return { solid, water };
}
