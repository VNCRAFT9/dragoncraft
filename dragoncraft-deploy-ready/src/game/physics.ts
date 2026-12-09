import { B } from "./blocks";
import type { World } from "./world";

export interface Body {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  w: number;
  h: number;
  onGround: boolean;
  inWater: boolean;
  step: boolean;
  hitWall: boolean;
}

export function newBody(x: number, y: number, z: number, w: number, h: number, step = true): Body {
  return { x, y, z, vx: 0, vy: 0, vz: 0, w, h, onGround: false, inWater: false, step, hitWall: false };
}

export function collides(world: World, b: Body, x: number, y: number, z: number): boolean {
  const hw = b.w / 2;
  const x0 = Math.floor(x - hw);
  const x1 = Math.floor(x + hw);
  const z0 = Math.floor(z - hw);
  const z1 = Math.floor(z + hw);
  const y0 = Math.floor(y);
  const y1 = Math.floor(y + b.h - 0.001);
  for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) for (let iy = y0; iy <= y1; iy++) if (world.solidAt(ix, iy, iz)) return true;
  return false;
}

/** moves a body, returns the fall impact speed (>0 when it landed this call) */
export function moveBody(world: World, b: Body, dt: number): number {
  let impact = 0;
  b.hitWall = false;
  const wasGround = b.onGround;
  b.y += b.vy * dt;
  b.onGround = false;
  if (collides(world, b, b.x, b.y, b.z)) {
    if (b.vy < 0) {
      b.y = Math.floor(b.y) + 1;
      impact = -b.vy;
      b.onGround = true;
    } else {
      b.y = Math.floor(b.y + b.h) - b.h - 0.0001;
    }
    b.vy = 0;
  }
  // x
  const nx = b.x + b.vx * dt;
  if (collides(world, b, nx, b.y, b.z)) {
    let stepped = false;
    if (b.step && (wasGround || b.onGround) && !collides(world, b, nx, Math.floor(b.y) + 1.001, b.z)) {
      if (!collides(world, b, b.x, Math.floor(b.y) + 1.001, b.z)) {
        b.x = nx;
        b.y = Math.floor(b.y) + 1.001;
        stepped = true;
      }
    }
    if (!stepped) {
      b.vx = 0;
      b.hitWall = true;
    }
  } else b.x = nx;
  // z
  const nz = b.z + b.vz * dt;
  if (collides(world, b, b.x, b.y, nz)) {
    let stepped = false;
    if (b.step && (wasGround || b.onGround) && !collides(world, b, b.x, Math.floor(b.y) + 1.001, nz)) {
      if (!collides(world, b, b.x, Math.floor(b.y) + 1.001, b.z)) {
        b.z = nz;
        b.y = Math.floor(b.y) + 1.001;
        stepped = true;
      }
    }
    if (!stepped) {
      b.vz = 0;
      b.hitWall = true;
    }
  } else b.z = nz;
  const wb = world.getBlock(Math.floor(b.x), Math.floor(b.y + 0.4), Math.floor(b.z));
  b.inWater = wb === B.WATER;
  return impact;
}
