import { B } from "./blocks";
import { MobKind, Model, animateModel, createModel, DRAGON_SCALE } from "./models";
import { Body, moveBody, newBody } from "./physics";
import type { World } from "./world";

export interface MobInfo {
  name: string;
  hp: number;
  w: number;
  h: number;
  speed: number;
  dmg: number;
  reach: number;
  cd: number;
  aggro: number;
  hostile: boolean;
}

export const MOB_INFO: Record<string, MobInfo> = {
  zombie: { name: "Xác sống", hp: 22, w: 0.6, h: 1.8, speed: 2.6, dmg: 4, reach: 1.7, cd: 1.1, aggro: 30, hostile: true },
  skeleton: { name: "Bộ xương", hp: 18, w: 0.55, h: 1.8, speed: 2.8, dmg: 4, reach: 1.5, cd: 2.0, aggro: 28, hostile: true },
  spider: { name: "Nhện khổng lồ", hp: 20, w: 1.2, h: 0.9, speed: 3.6, dmg: 3, reach: 1.6, cd: 0.9, aggro: 24, hostile: true },
  ogre: { name: "Yêu khổng lồ", hp: 90, w: 1.2, h: 3.6, speed: 2.4, dmg: 11, reach: 3.2, cd: 1.8, aggro: 30, hostile: true },
  cow: { name: "Bò", hp: 10, w: 0.9, h: 1.4, speed: 1.2, dmg: 0, reach: 0, cd: 0, aggro: 0, hostile: false },
  pig: { name: "Heo", hp: 10, w: 0.9, h: 0.9, speed: 1.3, dmg: 0, reach: 0, cd: 0, aggro: 0, hostile: false },
  dragon: { name: "Rồng", hp: 320, w: 3.4, h: 4.4, speed: 4, dmg: 14, reach: 6, cd: 1.5, aggro: 130, hostile: true },
  fb: { name: "Cầu lửa", hp: 1, w: 0.8, h: 0.8, speed: 0, dmg: 8, reach: 0, cd: 0, aggro: 0, hostile: false },
  arrow: { name: "Mũi tên", hp: 1, w: 0.2, h: 0.2, speed: 0, dmg: 4, reach: 0, cd: 0, aggro: 0, hostile: false },
};

export interface Target {
  id: string;
  x: number;
  y: number;
  z: number;
}

export interface Mob {
  id: number;
  kind: MobKind;
  variant: number;
  body: Body;
  yaw: number;
  hp: number;
  maxHp: number;
  model: Model;
  state: string;
  t: number;
  cd: number;
  atk: number;
  hurt: number;
  dead: boolean;
  life: number;
  dmg: number;
  lair?: string;
  homeX: number;
  homeZ: number;
  ang: number;
  dur: number;
  burst: number;
  bcd: number;
  wt: number;
  wdx: number;
  wdz: number;
  anim: number;
  yOff: number;
  remote: boolean;
  tx: number;
  ty: number;
  tz: number;
  tyaw: number;
  speedAnim: number;
  flee: number;
}

export interface MobCtx {
  world: World;
  targets: Target[];
  time: number;
  hurt(t: Target, dmg: number, fx: number, fz: number): void;
  shoot(kind: "fb" | "arrow", variant: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, dmg: number): void;
  explode(x: number, y: number, z: number, r: number, variant: number, dmg: number): void;
}

export function makeMob(id: number, kind: MobKind, variant: number, x: number, y: number, z: number, remote = false): Mob {
  const info = MOB_INFO[kind] ?? MOB_INFO.zombie;
  const model = createModel(kind, variant);
  return {
    id,
    kind,
    variant,
    body: newBody(x, y, z, info.w, info.h, kind !== "dragon"),
    yaw: Math.random() * 6.28,
    hp: info.hp,
    maxHp: info.hp,
    model,
    state: kind === "dragon" ? "circle" : "idle",
    t: 0,
    cd: 1,
    atk: 0,
    hurt: 0,
    dead: false,
    life: kind === "fb" ? 6 : kind === "arrow" ? 5 : 0,
    dmg: info.dmg,
    homeX: x,
    homeZ: z,
    ang: Math.random() * 6.28,
    dur: 10,
    burst: 0,
    bcd: 0,
    wt: 0,
    wdx: 0,
    wdz: 0,
    anim: 0,
    yOff: kind === "dragon" ? 2.9 : 0,
    remote,
    tx: x,
    ty: y,
    tz: z,
    tyaw: 0,
    speedAnim: 0,
    flee: 0,
  };
}

function nearest(m: Mob, targets: Target[]): { t: Target; d: number; dh: number } | null {
  let best: Target | null = null;
  let bd = Infinity;
  for (const t of targets) {
    const dx = t.x - m.body.x;
    const dy = t.y - m.body.y;
    const dz = t.z - m.body.z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d < bd) {
      bd = d;
      best = t;
    }
  }
  if (!best) return null;
  return { t: best, d: bd, dh: Math.hypot(best.x - m.body.x, best.z - m.body.z) };
}

function angLerp(a: number, b: number, t: number) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * Math.min(1, t);
}

function gravity(m: Mob, dt: number) {
  const b = m.body;
  if (b.inWater) {
    b.vy += 14 * dt;
    b.vy *= 0.92;
    if (b.vy > 3) b.vy = 3;
  } else {
    b.vy -= 26 * dt;
    if (b.vy < -50) b.vy = -50;
  }
}

function walk(m: Mob, dx: number, dz: number, speed: number, dt: number) {
  const b = m.body;
  const l = Math.hypot(dx, dz);
  let tx = 0;
  let tz = 0;
  if (l > 0.001) {
    tx = (dx / l) * speed;
    tz = (dz / l) * speed;
    m.yaw = angLerp(m.yaw, Math.atan2(dx, dz), dt * 8);
  }
  const k = Math.min(1, dt * 9);
  b.vx += (tx - b.vx) * k;
  b.vz += (tz - b.vz) * k;
  m.speedAnim = Math.hypot(b.vx, b.vz);
}

function walker(m: Mob, dt: number, ctx: MobCtx) {
  const info = MOB_INFO[m.kind];
  const b = m.body;
  const n = nearest(m, ctx.targets);
  m.cd -= dt;
  m.atk = Math.max(0, m.atk - dt * 3);
  let dx = 0;
  let dz = 0;
  let speed = info.speed;
  if (!info.hostile) {
    m.wt -= dt;
    if (m.flee > 0) {
      m.flee -= dt;
      if (n) {
        dx = b.x - n.t.x;
        dz = b.z - n.t.z;
      }
      speed = info.speed * 2.6;
    } else {
      if (m.wt <= 0) {
        m.wt = 2 + Math.random() * 4;
        const a = Math.random() * Math.PI * 2;
        const still = Math.random() < 0.4;
        m.wdx = still ? 0 : Math.cos(a);
        m.wdz = still ? 0 : Math.sin(a);
      }
      dx = m.wdx;
      dz = m.wdz;
    }
  } else if (n && n.d < info.aggro) {
    const tx = n.t.x - b.x;
    const tz = n.t.z - b.z;
    if (m.kind === "skeleton") {
      if (n.dh < 8) {
        dx = -tx;
        dz = -tz;
      } else if (n.dh > 14) {
        dx = tx;
        dz = tz;
      } else {
        m.yaw = angLerp(m.yaw, Math.atan2(tx, tz), dt * 8);
        dx = Math.cos(ctx.time * 0.7 + m.id) * 0.3;
        dz = Math.sin(ctx.time * 0.7 + m.id) * 0.3;
      }
      if (m.cd <= 0 && n.dh < 22) {
        m.cd = info.cd + Math.random();
        const sx = b.x;
        const sy = b.y + 1.5;
        const sz = b.z;
        const ex = n.t.x - sx;
        const ey = n.t.y + 1.2 - sy + n.dh * 0.06;
        const ez = n.t.z - sz;
        const l = Math.hypot(ex, ey, ez);
        ctx.shoot("arrow", 0, sx, sy, sz, (ex / l) * 24, (ey / l) * 24, (ez / l) * 24, info.dmg);
        m.atk = 1;
      }
    } else {
      dx = tx;
      dz = tz;
      if (n.dh < info.reach && Math.abs(n.t.y - b.y) < info.h + 0.6 && m.cd <= 0) {
        m.cd = info.cd;
        m.atk = 1;
        ctx.hurt(n.t, info.dmg, b.x, b.z);
      }
      if (m.kind === "spider" && n.dh < 5 && n.dh > 2.5 && b.onGround && m.cd <= 0.3) {
        b.vy = 8;
        b.vx = (tx / n.dh) * 8;
        b.vz = (tz / n.dh) * 8;
        m.cd = 1.2;
      }
    }
  } else {
    m.wt -= dt;
    if (m.wt <= 0) {
      m.wt = 2 + Math.random() * 4;
      const a = Math.random() * Math.PI * 2;
      const still = Math.random() < 0.5;
      m.wdx = still ? 0 : Math.cos(a);
      m.wdz = still ? 0 : Math.sin(a);
    }
    dx = m.wdx;
    dz = m.wdz;
    speed *= 0.5;
  }
  walk(m, dx, dz, speed, dt);
  if (b.hitWall && b.onGround) b.vy = 8.6;
  gravity(m, dt);
  moveBody(ctx.world, b, dt);
  if (b.y < -20) m.dead = true;
}

function steer(m: Mob, dx: number, dy: number, dz: number, spd: number, dt: number) {
  const b = m.body;
  const l = Math.hypot(dx, dy, dz) || 1;
  const s = Math.min(spd, l * 1.6);
  const k = Math.min(1, dt * 1.6);
  b.vx += ((dx / l) * s - b.vx) * k;
  b.vy += ((dy / l) * s - b.vy) * k;
  b.vz += ((dz / l) * s - b.vz) * k;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.z += b.vz * dt;
  const h = Math.hypot(b.vx, b.vz);
  if (h > 0.5) m.yaw = angLerp(m.yaw, Math.atan2(b.vx, b.vz), dt * 2.2);
  m.speedAnim = h;
}

function dragonAI(m: Mob, dt: number, ctx: MobCtx) {
  const b = m.body;
  const info = MOB_INFO.dragon;
  const n = nearest(m, ctx.targets);
  const tg = n && n.d < info.aggro ? n : null;
  m.t += dt;
  m.cd -= dt;
  m.bcd -= dt;
  m.atk = Math.max(0, m.atk - dt * 2);
  const gAt = (x: number, z: number) => ctx.world.terrain.height(Math.floor(x), Math.floor(z));
  const fwdX = Math.sin(m.yaw);
  const fwdZ = Math.cos(m.yaw);
  m.anim = 0;
  const shootAt = (t: Target) => {
    const mx = b.x + fwdX * 7.5;
    const my = b.y + 3.6;
    const mz = b.z + fwdZ * 7.5;
    const ex = t.x - mx;
    const ey = t.y + 1.0 - my;
    const ez = t.z - mz;
    const l = Math.hypot(ex, ey, ez) || 1;
    const sp = m.variant === 2 ? 40 : m.variant === 1 ? 26 : 30;
    ctx.shoot("fb", m.variant, mx, my, mz, (ex / l) * sp, (ey / l) * sp, (ez / l) * sp, 8 + m.variant);
    m.atk = 1;
  };

  switch (m.state) {
    case "circle":
    default: {
      m.anim = 0;
      const cx = tg ? tg.t.x : m.homeX;
      const cz = tg ? tg.t.z : m.homeZ;
      const r = tg ? 26 : 22;
      m.ang += (14 / r) * dt;
      const dx = cx + Math.cos(m.ang) * r - b.x;
      const dz = cz + Math.sin(m.ang) * r - b.z;
      const gh = gAt(b.x, b.z);
      const alt = Math.max(tg ? tg.t.y + 16 : gh + 16, gh + 13);
      steer(m, dx, alt - b.y, dz, 15, dt);
      if (tg && tg.dh < 75 && m.cd <= 0 && m.burst <= 0) {
        m.burst = 3 + Math.floor(Math.random() * 3);
        m.cd = 3.5;
      }
      if (m.burst > 0 && m.bcd <= 0 && tg) {
        shootAt(tg.t);
        m.burst--;
        m.bcd = 0.45;
      }
      if (tg && m.t > m.dur && m.burst <= 0) {
        m.t = 0;
        m.dur = 8 + Math.random() * 6;
        if (m.hp < m.maxHp * 0.8 || Math.random() < 0.55) m.state = "land";
      }
      break;
    }
    case "land": {
      m.anim = 1;
      if (!tg) {
        m.state = "circle";
        break;
      }
      const lx = tg.t.x - fwdX * 0 + Math.cos(m.ang) * 7;
      const lz = tg.t.z + Math.sin(m.ang) * 7;
      const gy = gAt(lx, lz) + 1;
      const dx = lx - b.x;
      const dz = lz - b.z;
      const dh = Math.hypot(dx, dz);
      const targetY = dh > 14 ? Math.max(gy + 8, b.y - 4) : gy;
      steer(m, dx, targetY - b.y, dz, 14, dt);
      if (dh < 9 && b.y - gy < 2.5) {
        m.state = "ground";
        m.t = 0;
        b.vx = 0;
        b.vz = 0;
        b.vy = 0;
        b.y = Math.max(b.y, gy);
      }
      if (m.t > 14) {
        m.state = "circle";
        m.t = 0;
      }
      break;
    }
    case "ground": {
      m.anim = 2;
      if (!tg) {
        m.state = "takeoff";
        m.t = 0;
        break;
      }
      const tx = tg.t.x - b.x;
      const tz = tg.t.z - b.z;
      const bite = tg.dh < info.reach + 1.5;
      if (!bite) walk(m, tx, tz, 4.2, dt);
      else {
        walk(m, tx, tz, 0.5, dt);
        if (m.cd <= 0) {
          m.cd = info.cd;
          m.atk = 1;
          ctx.hurt(tg.t, info.dmg, b.x, b.z);
        }
      }
      if (!bite && tg.dh > 10 && m.cd <= 0 && m.bcd <= 0) {
        m.bcd = 2.2;
        shootAt(tg.t);
      }
      if (b.hitWall && b.onGround) b.vy = 9;
      gravity(m, dt);
      moveBody(ctx.world, b, dt);
      if (m.t > 15 || m.hp < m.maxHp * 0.25) {
        m.state = "takeoff";
        m.t = 0;
      }
      break;
    }
    case "takeoff": {
      m.anim = 1;
      b.vy = Math.min(b.vy + 30 * dt, 11);
      b.vx += (fwdX * 7 - b.vx) * dt * 2;
      b.vz += (fwdZ * 7 - b.vz) * dt * 2;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.y += b.vy * dt;
      m.speedAnim = 6;
      if (m.t > 2.4) {
        m.state = "circle";
        m.t = 0;
        m.dur = 10;
      }
      break;
    }
  }
}

function projectile(m: Mob, dt: number, ctx: MobCtx) {
  const b = m.body;
  m.life -= dt;
  if (m.life <= 0) {
    m.dead = true;
    if (m.kind === "fb") ctx.explode(b.x, b.y, b.z, 2.5, m.variant, m.dmg * 0.6);
    return;
  }
  if (m.kind === "arrow") b.vy -= 6 * dt;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.z += b.vz * dt;
  m.yaw = Math.atan2(b.vx, b.vz);
  const pitch = -Math.atan2(b.vy, Math.hypot(b.vx, b.vz));
  m.model.root.rotation.order = "YXZ";
  m.model.root.rotation.set(m.kind === "arrow" ? pitch : m.model.root.rotation.x, m.kind === "arrow" ? m.yaw : m.model.root.rotation.y, 0);
  const bl = ctx.world.getBlock(Math.floor(b.x), Math.floor(b.y), Math.floor(b.z));
  const hitBlock = bl !== B.AIR && bl !== B.WATER && bl !== B.LAVA && ctx.world.solidAt(Math.floor(b.x), Math.floor(b.y), Math.floor(b.z));
  if (hitBlock) {
    m.dead = true;
    if (m.kind === "fb") ctx.explode(b.x, b.y, b.z, m.variant === 0 ? 3.2 : 2.6, m.variant, m.dmg);
    return;
  }
  for (const t of ctx.targets) {
    const dx = t.x - b.x;
    const dy = t.y + 0.9 - b.y;
    const dz = t.z - b.z;
    const rr = m.kind === "fb" ? 1.7 : 0.9;
    if (dx * dx + dy * dy + dz * dz < rr * rr) {
      m.dead = true;
      if (m.kind === "fb") ctx.explode(b.x, b.y, b.z, m.variant === 0 ? 3.2 : 2.6, m.variant, m.dmg);
      else ctx.hurt(t, m.dmg, b.x - b.vx, b.z - b.vz);
      return;
    }
  }
}

export function updateMob(m: Mob, dt: number, ctx: MobCtx) {
  m.hurt = Math.max(0, m.hurt - dt);
  if (m.kind === "fb" || m.kind === "arrow") projectile(m, dt, ctx);
  else if (m.kind === "dragon") dragonAI(m, dt, ctx);
  else walker(m, dt, ctx);
}

export function syncModel(m: Mob, time: number) {
  const r = m.model.root;
  r.position.set(m.body.x, m.body.y + m.yOff, m.body.z);
  if (m.kind !== "fb" && m.kind !== "arrow") r.rotation.y = m.yaw;
  if (m.kind === "dragon") {
    r.rotation.order = "YXZ";
    const pitch = m.state === "ground" ? 0 : -Math.atan2(m.body.vy, Math.max(4, m.speedAnim)) * 0.8;
    r.rotation.x = pitch;
    r.rotation.z = Math.sin(time * 0.8 + m.id) * 0.05;
  }
  animateModel(m.model, time + m.id, m.speedAnim, m.atk, m.anim);
}

export const DRAGON_HIT_R = 3.6 * (DRAGON_SCALE / 1.7);
