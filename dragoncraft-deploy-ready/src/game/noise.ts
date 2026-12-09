export function mulberry32(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash3(seed: number, x: number, y: number, z: number): number {
  let h = (seed ^ Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h = h ^ (h >>> 16);
  h = Math.imul(h, 2246822519);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

export class Noise {
  seed: number;
  constructor(seed: number) {
    this.seed = seed | 0;
  }
  n2(x: number, y: number): number {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const u = fade(x - xi);
    const v = fade(y - yi);
    const s = this.seed;
    const a = hash3(s, xi, yi, 0);
    const b = hash3(s, xi + 1, yi, 0);
    const c = hash3(s, xi, yi + 1, 0);
    const d = hash3(s, xi + 1, yi + 1, 0);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  fbm2(x: number, y: number, oct = 4): number {
    let amp = 0.5;
    let f = 1;
    let sum = 0;
    let norm = 0;
    for (let i = 0; i < oct; i++) {
      sum += amp * this.n2(x * f, y * f);
      norm += amp;
      amp *= 0.5;
      f *= 2.03;
    }
    return sum / norm;
  }
  n3(x: number, y: number, z: number): number {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const zi = Math.floor(z);
    const u = fade(x - xi);
    const v = fade(y - yi);
    const w = fade(z - zi);
    const s = this.seed;
    const c000 = hash3(s, xi, yi, zi);
    const c100 = hash3(s, xi + 1, yi, zi);
    const c010 = hash3(s, xi, yi + 1, zi);
    const c110 = hash3(s, xi + 1, yi + 1, zi);
    const c001 = hash3(s, xi, yi, zi + 1);
    const c101 = hash3(s, xi + 1, yi, zi + 1);
    const c011 = hash3(s, xi, yi + 1, zi + 1);
    const c111 = hash3(s, xi + 1, yi + 1, zi + 1);
    const x00 = c000 + (c100 - c000) * u;
    const x10 = c010 + (c110 - c010) * u;
    const x01 = c001 + (c101 - c001) * u;
    const x11 = c011 + (c111 - c011) * u;
    const y0 = x00 + (x10 - x00) * v;
    const y1 = x01 + (x11 - x01) * v;
    return y0 + (y1 - y0) * w;
  }
}

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const smooth = (t: number) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};
