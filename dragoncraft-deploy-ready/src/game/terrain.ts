import { Noise, clamp, smooth } from "./noise";

export const H = 112;
export const SEA = 28;
export const CS = 16;

export type Biome = "ocean" | "beach" | "plains" | "forest" | "desert" | "snow" | "mountain";

export class Terrain {
  seed: number;
  nE: Noise;
  nM: Noise;
  nD: Noise;
  nT: Noise;
  nW: Noise;
  nC1: Noise;
  nC2: Noise;
  hCache = new Map<number, number>();

  constructor(seed: number) {
    this.seed = seed;
    this.nE = new Noise(seed + 1);
    this.nM = new Noise(seed + 2);
    this.nD = new Noise(seed + 3);
    this.nT = new Noise(seed + 4);
    this.nW = new Noise(seed + 5);
    this.nC1 = new Noise(seed + 6);
    this.nC2 = new Noise(seed + 7);
  }

  height(x: number, z: number): number {
    const key = (x + 100000) * 200003 + (z + 100000);
    const c = this.hCache.get(key);
    if (c !== undefined) return c;
    const e = this.nE.fbm2(x * 0.0042, z * 0.0042, 4);
    let h = 33 + (e - 0.5) * 50;
    const m = this.nM.fbm2(x * 0.0105, z * 0.0105, 4);
    const mf = smooth((m - 0.56) / 0.2) * smooth((e - 0.4) / 0.2);
    h += mf * 52;
    h += (this.nD.fbm2(x * 0.06, z * 0.06, 2) - 0.5) * 5;
    const r = Math.floor(clamp(h, 3, H - 12));
    if (this.hCache.size > 60000) this.hCache.clear();
    this.hCache.set(key, r);
    return r;
  }

  temp(x: number, z: number) {
    return this.nT.fbm2(x * 0.0032 + 500, z * 0.0032, 3);
  }
  moist(x: number, z: number) {
    return this.nW.fbm2(x * 0.0035 - 300, z * 0.0035 + 90, 3);
  }

  biome(x: number, z: number, h?: number): Biome {
    const hh = h ?? this.height(x, z);
    if (hh < SEA) return "ocean";
    if (hh <= SEA + 1) return "beach";
    if (hh > 66) return "mountain";
    const t = this.temp(x, z);
    const mo = this.moist(x, z);
    if (t < 0.42) return "snow";
    if (t > 0.58 && mo < 0.5) return "desert";
    if (mo > 0.52) return "forest";
    return "plains";
  }

  isCave(x: number, y: number, z: number): boolean {
    const a = this.nC1.n3(x * 0.05, y * 0.07, z * 0.05);
    if (Math.abs(a - 0.5) > 0.06) return false;
    const b = this.nC2.n3(x * 0.05 + 40, y * 0.07, z * 0.05 + 40);
    return Math.abs(b - 0.5) < 0.06;
  }

  findSpawn(): { x: number; z: number } {
    for (let r = 0; r < 4000; r += 12) {
      const steps = Math.max(1, Math.floor(r / 6));
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const x = Math.round(Math.cos(a) * r);
        const z = Math.round(Math.sin(a) * r);
        const h = this.height(x, z);
        const b = this.biome(x, z, h);
        if ((b === "plains" || b === "forest") && h > SEA + 2) return { x, z };
      }
    }
    return { x: 0, z: 0 };
  }
}
