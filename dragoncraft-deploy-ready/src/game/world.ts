import type { Mesh } from "three";
import { B, BLOCKS } from "./blocks";
import { hash3 } from "./noise";
import { Placer, Structures } from "./structures";
import { CS, H, SEA, Terrain } from "./terrain";

export class Chunk {
  cx: number;
  cz: number;
  data = new Uint8Array(CS * CS * H);
  top = new Int16Array(CS * CS);
  terr = new Int16Array(CS * CS);
  lights: number[] = [];
  solid: Mesh | null = null;
  water: Mesh | null = null;
  meshed = false;
  dirty = true;
  constructor(cx: number, cz: number) {
    this.cx = cx;
    this.cz = cz;
  }
}

export const idx = (lx: number, y: number, lz: number) => (y * CS + lz) * CS + lx;
const blocksSky = (b: number) => BLOCKS[b].opaque || b === B.LEAVES || b === B.SPRUCE;
const isPointLight = (b: number) => b === B.LANTERN || b === B.GLOW;

export class World {
  seed: number;
  terrain: Terrain;
  structs: Structures;
  chunks = new Map<number, Chunk>();
  edits = new Map<number, Map<number, number>>();
  onDirty: ((cx: number, cz: number) => void) | null = null;

  constructor(seed: number) {
    this.seed = seed;
    this.terrain = new Terrain(seed);
    this.structs = new Structures(this.terrain);
  }

  key(cx: number, cz: number) {
    return (cx + 32768) * 65536 + (cz + 32768);
  }
  getChunk(cx: number, cz: number): Chunk | undefined {
    return this.chunks.get(this.key(cx, cz));
  }
  has(cx: number, cz: number) {
    return this.chunks.has(this.key(cx, cz));
  }

  ensure(cx: number, cz: number): Chunk {
    const k = this.key(cx, cz);
    let c = this.chunks.get(k);
    if (!c) {
      c = this.generate(cx, cz);
      this.chunks.set(k, c);
    }
    return c;
  }

  unload(cx: number, cz: number) {
    this.chunks.delete(this.key(cx, cz));
  }

  getBlock(x: number, y: number, z: number): number {
    if (y < 0) return B.BEDROCK;
    if (y >= H) return B.AIR;
    const c = this.chunks.get(this.key(x >> 4, z >> 4));
    if (!c) return B.AIR;
    return c.data[idx(x & 15, y, z & 15)];
  }

  /** for physics: unloaded chunks behave as solid walls */
  solidAt(x: number, y: number, z: number): boolean {
    if (y < 0) return true;
    if (y >= H) return false;
    const c = this.chunks.get(this.key(x >> 4, z >> 4));
    if (!c) return true;
    return BLOCKS[c.data[idx(x & 15, y, z & 15)]].solid;
  }

  topAt(x: number, z: number): number {
    const c = this.chunks.get(this.key(x >> 4, z >> 4));
    if (!c) return -1;
    return c.top[(x & 15) + (z & 15) * CS];
  }

  setBlock(x: number, y: number, z: number, b: number, record = true) {
    if (y < 0 || y >= H) return;
    const cx = x >> 4;
    const cz = z >> 4;
    const lx = x & 15;
    const lz = z & 15;
    const k = this.key(cx, cz);
    const c = this.chunks.get(k);
    const i = idx(lx, y, lz);
    if (record) {
      let m = this.edits.get(k);
      if (!m) {
        m = new Map();
        this.edits.set(k, m);
      }
      m.set(i, b);
    }
    if (!c) return;
    const old = c.data[i];
    c.data[i] = b;
    if (isPointLight(old) || isPointLight(b)) {
      c.lights = c.lights.filter((_, n) => {
        const t = Math.floor(n / 3) * 3;
        return !(c.lights[t] === x && c.lights[t + 1] === y && c.lights[t + 2] === z);
      });
      if (isPointLight(b)) c.lights.push(x, y, z);
    }
    const ti = lx + lz * CS;
    if (blocksSky(b)) {
      if (y > c.top[ti]) c.top[ti] = y;
    } else if (y === c.top[ti]) {
      let t = y - 1;
      while (t > 0 && !blocksSky(c.data[idx(lx, t, lz)])) t--;
      c.top[ti] = t;
    }
    this.dirty(cx, cz);
    if (lx === 0) this.dirty(cx - 1, cz);
    if (lx === 15) this.dirty(cx + 1, cz);
    if (lz === 0) this.dirty(cx, cz - 1);
    if (lz === 15) this.dirty(cx, cz + 1);
    if (lx === 0 && lz === 0) this.dirty(cx - 1, cz - 1);
    if (lx === 15 && lz === 15) this.dirty(cx + 1, cz + 1);
    if (lx === 0 && lz === 15) this.dirty(cx - 1, cz + 1);
    if (lx === 15 && lz === 0) this.dirty(cx + 1, cz - 1);
  }

  private dirty(cx: number, cz: number) {
    const c = this.getChunk(cx, cz);
    if (c) c.dirty = true;
    if (this.onDirty) this.onDirty(cx, cz);
  }

  allEdits(): [number, number, number, number][] {
    const out: [number, number, number, number][] = [];
    this.edits.forEach((m, k) => {
      const cx = Math.floor(k / 65536) - 32768;
      const cz = (k % 65536) - 32768;
      m.forEach((b, i) => {
        const lx = i % CS;
        const lz = Math.floor(i / CS) % CS;
        const y = Math.floor(i / (CS * CS));
        out.push([cx * 16 + lx, y, cz * 16 + lz, b]);
      });
    });
    return out;
  }

  lightsNear(cx: number, cz: number): number[] {
    const out: number[] = [];
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        const c = this.getChunk(cx + a, cz + b);
        if (c && c.lights.length) for (const v of c.lights) out.push(v);
      }
    }
    return out;
  }

  // ------------------------------------------------------------ generation
  private generate(cx: number, cz: number): Chunk {
    const ch = new Chunk(cx, cz);
    const T = this.terrain;
    const seed = this.seed;
    const x0 = cx * CS;
    const z0 = cz * CS;
    const d = ch.data;

    for (let lz = 0; lz < CS; lz++) {
      for (let lx = 0; lx < CS; lx++) {
        const x = x0 + lx;
        const z = z0 + lz;
        const h = T.height(x, z);
        const biome = T.biome(x, z, h);
        ch.terr[lx + lz * CS] = h;
        let top: number = B.GRASS;
        let sub: number = B.DIRT;
        if (biome === "beach" || biome === "ocean") {
          top = B.SAND;
          sub = B.SAND;
        } else if (biome === "desert") {
          top = B.SAND;
          sub = B.SANDSTONE;
        } else if (biome === "snow") {
          top = B.SNOW;
        } else if (biome === "mountain") {
          top = h > 82 ? B.SNOW : hash3(seed, x, 5, z) < 0.15 ? B.GRAVEL : B.STONE;
          sub = B.STONE;
        }
        if (biome === "ocean" && h < SEA - 4) top = hash3(seed, x, 6, z) < 0.5 ? B.GRAVEL : B.SAND;
        for (let y = 0; y <= h; y++) {
          let b: number;
          if (y === 0) b = B.BEDROCK;
          else if (y === 1 && hash3(seed, x, 1, z) < 0.5) b = B.BEDROCK;
          else if (y === h) b = top;
          else if (y > h - 4) b = sub;
          else {
            b = B.STONE;
            const r = hash3(seed + 9, x, y, z);
            if (r < 0.013 && y < 70) b = B.COAL;
            else if (r < 0.02 && y < 48) b = B.IRON;
            else if (r < 0.0235 && y < 24) b = B.GOLD;
            else if (r < 0.025 && y < 14) b = B.DIAMOND;
          }
          if (y >= 4 && y < h - 2 && T.isCave(x, y, z)) b = y < 10 ? B.LAVA : B.AIR;
          d[idx(lx, y, lz)] = b;
        }
        if (h < SEA) {
          for (let y = h + 1; y <= SEA; y++) d[idx(lx, y, lz)] = B.WATER;
          if (T.temp(x, z) < 0.4) d[idx(lx, SEA, lz)] = B.ICE;
        }
      }
    }

    // trees & cacti
    const setLocal = (x: number, y: number, z: number, b: number, onlyAir: boolean) => {
      if (y < 0 || y >= H) return;
      const lx = x - x0;
      const lz = z - z0;
      if (lx < 0 || lx >= CS || lz < 0 || lz >= CS) return;
      const i = idx(lx, y, lz);
      if (onlyAir && d[i] !== B.AIR) return;
      d[i] = b;
    };
    for (let x = x0 - 3; x < x0 + CS + 3; x++) {
      for (let z = z0 - 3; z < z0 + CS + 3; z++) {
        const r = hash3(seed + 21, x, 0, z);
        if (r > 0.05) continue;
        const h = T.height(x, z);
        if (h <= SEA + 1) continue;
        const biome = T.biome(x, z, h);
        let prob = 0;
        if (biome === "forest") prob = 0.042;
        else if (biome === "plains") prob = 0.006;
        else if (biome === "snow") prob = 0.016;
        else if (biome === "mountain") prob = h < 74 ? 0.01 : 0;
        else if (biome === "desert") prob = 0.004;
        if (r >= prob) continue;
        const r2 = hash3(seed + 22, x, 1, z);
        if (biome === "desert") {
          const ch = 2 + Math.floor(r2 * 3);
          for (let y = 1; y <= ch; y++) setLocal(x, h + y, z, B.CACTUS, false);
        } else if (biome === "snow" || biome === "mountain") {
          const th = 6 + Math.floor(r2 * 4);
          for (let y = 1; y <= th; y++) setLocal(x, h + y, z, B.SPRUCELOG, false);
          const topY = h + th;
          for (let y = topY + 1; y >= h + 3; y--) {
            const rad = Math.min(3, Math.floor((topY + 2 - y) / 2));
            for (let a = -rad; a <= rad; a++) {
              for (let b = -rad; b <= rad; b++) {
                if (Math.abs(a) + Math.abs(b) > rad + (rad > 1 ? 1 : 0)) continue;
                setLocal(x + a, y, z + b, B.SPRUCE, true);
              }
            }
          }
        } else {
          const big = r2 > 0.93;
          const th = big ? 8 + Math.floor(r2 * 20) % 4 : 4 + Math.floor(r2 * 3);
          for (let y = 1; y <= th; y++) setLocal(x, h + y, z, B.LOG, false);
          const topY = h + th;
          const R2 = big ? 3 : 2;
          for (let dy = -2; dy <= 1; dy++) {
            const rad = dy >= 0 ? R2 - 1 : R2;
            for (let a = -rad; a <= rad; a++) {
              for (let b = -rad; b <= rad; b++) {
                if (Math.abs(a) === rad && Math.abs(b) === rad && (dy >= 0 || hash3(seed, x + a, topY + dy, z + b) < 0.5)) continue;
                setLocal(x + a, topY + dy, z + b, B.LEAVES, true);
              }
            }
          }
        }
      }
    }

    // structures
    const placer: Placer = {
      cx0: x0,
      cz0: z0,
      set: (x, y, z, b) => setLocal(x, y, z, b, false),
      setIfAir: (x, y, z, b) => setLocal(x, y, z, b, true),
      ground: (x, z) => {
        const lx = x - x0;
        const lz = z - z0;
        if (lx >= 0 && lx < CS && lz >= 0 && lz < CS) return ch.terr[lx + lz * CS];
        return T.height(x, z);
      },
    };
    this.structs.place(placer);

    // edits
    const em = this.edits.get(this.key(cx, cz));
    if (em) em.forEach((b, i) => (d[i] = b));

    // heightmap + lights
    for (let lz = 0; lz < CS; lz++) {
      for (let lx = 0; lx < CS; lx++) {
        let t = H - 1;
        while (t > 0 && !blocksSky(d[idx(lx, t, lz)])) t--;
        ch.top[lx + lz * CS] = t;
      }
    }
    for (let y = 0; y < H; y++) {
      for (let lz = 0; lz < CS; lz++) {
        for (let lx = 0; lx < CS; lx++) {
          const b = d[idx(lx, y, lz)];
          if (b === B.LANTERN || b === B.GLOW) ch.lights.push(x0 + lx, y, z0 + lz);
        }
      }
    }
    return ch;
  }
}
