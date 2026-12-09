import * as THREE from "three";
import { ATLAS_COLS, B, BLOCKS, TILE, buildAtlas } from "./blocks";
import { Env, Post, Quality, makeTerrainMaterial, makeWaterMaterial } from "./env";
import { Inventory, Slot } from "./inventory";
import { I, ITEMS, RECIPES, itemDef, rollLoot } from "./items";
import { buildChunk } from "./mesher";
import { MOB_INFO, Mob, MobCtx, Target, makeMob, syncModel, updateMob } from "./mobs";
import { DRAGON_NAMES, MobKind, Model, animateModel, createModel, makeNameTag } from "./models";
import { MP_URL, NetSession, netSync } from "./net";
import { hash3, mulberry32 } from "./noise";
import { Body, moveBody, newBody } from "./physics";
import { STRUCT_NAMES } from "./structures";
import { CS, H } from "./terrain";
import { Chunk, World } from "./world";

export const DAY_SEC = 720;
export const SAVE_KEY = "rlcraft_vn_save_v1";

export interface SaveData {
  seed: number;
  edits: [number, number, number, number][];
  inv: unknown;
  x: number;
  y: number;
  z: number;
  hp: number;
  hunger: number;
  thirst: number;
  age: number;
  killed: string[];
}

export interface Hud {
  hp: number;
  hunger: number;
  thirst: number;
  armor: number;
  inv: (Slot | null)[];
  sel: number;
  x: number;
  y: number;
  z: number;
  biome: string;
  temp: string;
  clock: string;
  day: number;
  night: boolean;
  players: { name: string; hp: number }[];
  room: string | null;
  host: boolean;
  boss: { name: string; hp: number; max: number } | null;
  nearest: { name: string; dist: number; rel: number } | null;
  toasts: { id: number; msg: string }[];
  chat: string[];
  dead: boolean;
  fps: number;
  underwater: boolean;
  mining: number;
  target: string | null;
  quality: Quality;
  loading: number;
}

export interface EngineOpts {
  canvas: HTMLCanvasElement;
  seed: number;
  name: string;
  quality: Quality;
  touch: boolean;
  net: NetSession | null;
  save: SaveData | null;
  onHud: (h: Hud) => void;
}

interface RemotePlayer {
  id: string;
  name: string;
  model: Model;
  tag: THREE.Sprite;
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  yaw: number;
  tyaw: number;
  hp: number;
  speed: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

interface Arrow {
  model: Model;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

const BIOME_NAMES: Record<string, string> = {
  ocean: "Đại dương",
  beach: "Bãi biển",
  plains: "Đồng cỏ",
  forest: "Rừng rậm",
  desert: "Sa mạc",
  snow: "Vùng tuyết",
  mountain: "Núi cao",
};

export class Engine {
  opts: EngineOpts;
  canvas: HTMLCanvasElement;
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  env: Env;
  post: Post | null = null;
  world: World;
  terrainMat: THREE.MeshLambertMaterial;
  waterMat: THREE.ShaderMaterial;
  atlasTex: THREE.CanvasTexture;
  quality: Quality;
  touch: boolean;
  R = 5;
  offsets: [number, number][] = [];

  // player
  p: Body = newBody(0, 80, 0, 0.6, 1.8);
  yaw = 0;
  pitch = 0;
  hp = 20;
  hunger = 16;
  thirst = 16;
  inv = new Inventory();
  dead = false;
  invul = 0;
  spawn = { x: 0, y: 80, z: 0 };
  damageFlash = 0;
  sprintToggle = false;
  fov = 72;
  fovCur = 72;
  bob = 0;

  input = { kf: 0, ks: 0, jf: 0, js: 0, jump: false, sprint: false, breakHeld: false, useHeld: false, usePressed: false };
  keys = new Set<string>();
  locked = false;
  paused = false;

  // interaction
  targetBlock: { x: number; y: number; z: number; nx: number; ny: number; nz: number; b: number; dist: number } | null = null;
  targetMob: Mob | null = null;
  mining = { x: 0, y: 0, z: 0, p: 0, active: false };
  atkCd = 0;
  useCd = 0;
  swing = 0;
  highlight: THREE.LineSegments;
  crack: THREE.Mesh;
  hand: THREE.Mesh;
  handTex: THREE.Texture;
  handId = -1;

  // entities
  mobs = new Map<number, Mob>();
  remote = new Map<string, RemotePlayer>();
  arrows: Arrow[] = [];
  particles: Particle[] = [];
  nextId = (Date.now() % 100000) * 10 + 1;
  killed = new Set<string>();

  // time
  ageBase = 0;
  ageStamp = performance.now();
  raf = 0;
  last = performance.now();
  frame = 0;
  fpsAcc = 0;
  fpsN = 0;
  fps = 60;
  lowFpsTime = 0;
  hudTimer = 0;
  saveTimer = 0;
  survTimer = 0;
  spawnTimer = 0;
  lairTimer = 0;
  coldT = 0;
  tempLabel = "Dễ chịu";
  nearest: { name: string; dist: number; rel: number; bearing: number } | null = null;
  nearTimer = 0;
  toasts: { id: number; msg: string; t: number }[] = [];
  chat: string[] = [];
  toastId = 1;
  loading = 0;
  disposed = false;
  rotDragon = 0;

  // net
  net: NetSession | null;
  auth = true;
  outEv: Record<string, unknown>[] = [];
  netSeq = 0;
  netBusy = false;
  netTimer = 0;
  netErr = 0;
  hostId = "";
  playerCount = 1;

  private tmpV = new THREE.Vector3();
  private blockColors = new Map<number, THREE.Color>();
  private atlasCtx: CanvasRenderingContext2D;
  private onResize: () => void;
  private listeners: [EventTarget, string, EventListener][] = [];

  constructor(opts: EngineOpts) {
    this.opts = opts;
    this.canvas = opts.canvas;
    this.touch = opts.touch;
    this.quality = opts.quality;
    this.net = opts.net;
    this.auth = !opts.net || opts.net.host;
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: this.quality === "low" && !this.touch, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.camera = new THREE.PerspectiveCamera(this.fov, w / h, 0.1, 400);
    this.camera.rotation.order = "YXZ";
    this.scene.add(this.camera);

    const atlas = buildAtlas();
    this.atlasCtx = atlas.getContext("2d")!;
    this.atlasTex = new THREE.CanvasTexture(atlas);
    this.atlasTex.magFilter = THREE.NearestFilter;
    this.atlasTex.minFilter = THREE.NearestFilter;
    this.atlasTex.generateMipmaps = false;
    this.atlasTex.colorSpace = THREE.SRGBColorSpace;
    this.terrainMat = makeTerrainMaterial(this.atlasTex);
    this.waterMat = makeWaterMaterial();
    this.env = new Env(this.scene, this.camera, this.quality, this.waterMat);

    this.world = new World(opts.seed);
    // hand + highlight
    this.handTex = this.atlasTex.clone();
    this.handTex.needsUpdate = true;
    this.handTex.repeat.set(1 / ATLAS_COLS, 1 / ATLAS_COLS);
    const hm = new THREE.MeshBasicMaterial({ map: this.handTex, transparent: true, alphaTest: 0.4, depthTest: false, side: THREE.DoubleSide, toneMapped: false });
    this.hand = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.38), hm);
    this.hand.renderOrder = 999;
    this.hand.frustumCulled = false;
    this.hand.visible = false;
    this.camera.add(this.hand);
    const eg = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.002, 1.002, 1.002));
    this.highlight = new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.6 }));
    this.highlight.visible = false;
    this.scene.add(this.highlight);
    this.crack = new THREE.Mesh(new THREE.BoxGeometry(1.006, 1.006, 1.006), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false }));
    this.crack.visible = false;
    this.scene.add(this.crack);
    // particles
    const pg = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 140; i++) {
      const m = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ color: 0xffffff }));
      m.visible = false;
      this.scene.add(m);
      this.particles.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0 });
    }

    this.applyQuality(this.quality, false);
    this.onResize = () => this.resize();
    this.addL(window, "resize", this.onResize);
    this.setupInput();

    // world state
    const sv = opts.save;
    if (sv) {
      for (const e of sv.edits) this.world.setBlock(e[0], e[1], e[2], e[3], true);
      this.killed = new Set(sv.killed ?? []);
      this.ageBase = sv.age;
    } else if (opts.net) {
      this.ageBase = opts.net.age / 1000;
      this.applyLog(opts.net.log);
      this.netSeq = opts.net.log.length;
    } else {
      this.ageBase = 0;
    }
    const sp = this.world.terrain.findSpawn();
    let sx = sp.x;
    let sz = sp.z;
    if (sv) {
      sx = Math.floor(sv.x);
      sz = Math.floor(sv.z);
    }
    this.preload(sx, sz, 3);
    const top = this.world.topAt(sx, sz);
    const spawnY = top + 2;
    this.spawn = { x: sp.x + 0.5, y: this.world.topAt(sp.x, sp.z) > 0 ? this.world.topAt(sp.x, sp.z) + 2 : spawnY, z: sp.z + 0.5 };
    if (!this.world.has(sp.x >> 4, sp.z >> 4)) this.world.ensure(sp.x >> 4, sp.z >> 4);
    this.spawn.y = this.safeY(this.spawn.x, this.spawn.z, this.world.terrain.height(sp.x, sp.z) + 2);
    if (sv) {
      this.p.x = sv.x;
      this.p.y = sv.y;
      this.p.z = sv.z;
      this.hp = sv.hp;
      this.hunger = sv.hunger;
      this.thirst = sv.thirst;
      this.inv.load(sv.inv);
    } else {
      this.p.x = this.spawn.x;
      this.p.y = this.spawn.y;
      this.p.z = this.spawn.z;
      this.inv.add(I.SWORD_WOOD, 1);
      this.inv.add(I.PICK_WOOD, 1);
      this.inv.add(I.BOW, 1);
      this.inv.add(I.ARROW, 20);
      this.inv.add(I.BREAD, 6);
      this.inv.add(B.LANTERN, 4);
      this.inv.add(B.PLANKS, 16);
    }
    this.toast("Chào mừng đến thế giới #" + (opts.seed >>> 0).toString(36).toUpperCase() + "! Hãy tìm tháp, lâu đài và hang rồng.");
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  // ------------------------------------------------------------ utility
  private safeY(x: number, z: number, y0: number): number {
    let y = y0;
    const bx = Math.floor(x);
    const bz = Math.floor(z);
    while (y < H - 3 && (this.world.solidAt(bx, y, bz) || this.world.solidAt(bx, y + 1, bz))) y++;
    return y;
  }

  private addL(t: EventTarget, type: string, fn: EventListener, opt?: AddEventListenerOptions) {
    t.addEventListener(type, fn, opt);
    this.listeners.push([t, type, fn]);
  }

  toast(msg: string) {
    this.toasts.push({ id: this.toastId++, msg, t: 6 });
    if (this.toasts.length > 5) this.toasts.shift();
  }

  get timeOfDay(): number {
    const age = this.ageBase + (performance.now() - this.ageStamp) / 1000;
    return (age / DAY_SEC + 0.04) % 1;
  }
  get dayNumber(): number {
    const age = this.ageBase + (performance.now() - this.ageStamp) / 1000;
    return Math.floor((age / DAY_SEC + 0.04)) + 1;
  }

  applyQuality(q: Quality, rebuild = true) {
    this.quality = q;
    const mobile = this.touch;
    const dpr = window.devicePixelRatio || 1;
    const prCap = mobile ? (q === "low" ? 0.8 : q === "med" ? 1.0 : 1.25) : q === "low" ? 1 : q === "med" ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(dpr, prCap));
    this.R = mobile ? (q === "low" ? 3 : q === "med" ? 4 : 5) : q === "low" ? 4 : q === "med" ? 6 : 8;
    this.renderer.shadowMap.enabled = q !== "low";
    this.env.quality = q;
    this.env.sun.castShadow = q !== "low";
    const sz = q === "high" ? 2048 : 1024;
    this.env.sun.shadow.mapSize.set(sz, sz);
    if (this.env.sun.shadow.map) {
      this.env.sun.shadow.map.dispose();
      this.env.sun.shadow.map = null;
    }
    this.terrainMat.needsUpdate = true;
    const far = this.R * CS;
    this.env.setFog(far * 0.45, far * 0.98);
    this.camera.far = far + 120;
    this.camera.updateProjectionMatrix();
    this.post?.dispose();
    this.post = null;
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    if (q !== "low") {
      const samples = q === "high" ? (mobile ? 0 : 4) : mobile ? 0 : 2;
      this.post = new Post(this.renderer, this.scene, this.camera, q, w, h, samples);
    }
    this.buildOffsets();
    if (rebuild) {
      this.world.chunks.forEach((c) => (c.dirty = true));
    }
  }

  private buildOffsets() {
    const r = this.R + 1;
    const o: [number, number][] = [];
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) if (dx * dx + dz * dz <= r * r + 1) o.push([dx, dz]);
    o.sort((a, b) => a[0] * a[0] + a[1] * a[1] - (b[0] * b[0] + b[1] * b[1]));
    this.offsets = o;
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.post?.resize(w, h);
  }

  blockColor(b: number): THREE.Color {
    let c = this.blockColors.get(b);
    if (c) return c;
    const t = BLOCKS[b].side;
    const col = t % ATLAS_COLS;
    const row = Math.floor(t / ATLAS_COLS);
    const d = this.atlasCtx.getImageData(col * TILE + 4, row * TILE + 4, 8, 8).data;
    let r = 0;
    let g = 0;
    let bl = 0;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] > 128) {
        r += d[i];
        g += d[i + 1];
        bl += d[i + 2];
        n++;
      }
    }
    n = Math.max(1, n);
    c = new THREE.Color(r / n / 255, g / n / 255, bl / n / 255);
    c.convertSRGBToLinear();
    this.blockColors.set(b, c);
    return c;
  }

  // ------------------------------------------------------------ chunks
  private preload(x: number, z: number, r: number) {
    const cx = x >> 4;
    const cz = z >> 4;
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) this.world.ensure(cx + dx, cz + dz);
  }

  private buildMesh(c: Chunk) {
    const g = buildChunk(this.world, c);
    if (c.solid) {
      this.scene.remove(c.solid);
      c.solid.geometry.dispose();
      c.solid = null;
    }
    if (c.water) {
      this.scene.remove(c.water);
      c.water.geometry.dispose();
      c.water = null;
    }
    if (g.solid) {
      const m = new THREE.Mesh(g.solid, this.terrainMat);
      m.castShadow = true;
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      this.scene.add(m);
      c.solid = m;
    }
    if (g.water) {
      const m = new THREE.Mesh(g.water, this.waterMat);
      m.renderOrder = 3;
      m.matrixAutoUpdate = false;
      this.scene.add(m);
      c.water = m;
    }
    c.meshed = true;
    c.dirty = false;
  }

  private disposeChunk(c: Chunk) {
    if (c.solid) {
      this.scene.remove(c.solid);
      c.solid.geometry.dispose();
    }
    if (c.water) {
      this.scene.remove(c.water);
      c.water.geometry.dispose();
    }
    this.world.unload(c.cx, c.cz);
  }

  private streamChunks() {
    const pcx = Math.floor(this.p.x / CS);
    const pcz = Math.floor(this.p.z / CS);
    const t0 = performance.now();
    let gen = 0;
    const genMax = this.touch ? 1 : 2;
    for (const o of this.offsets) {
      const cx = pcx + o[0];
      const cz = pcz + o[1];
      if (!this.world.has(cx, cz)) {
        this.world.ensure(cx, cz);
        gen++;
        if (gen >= genMax || performance.now() - t0 > 9) break;
      }
    }
    const R2 = this.R * this.R + 1;
    let built = 0;
    const budget = this.touch ? 5 : 7;
    const t1 = performance.now();
    for (const o of this.offsets) {
      if (o[0] * o[0] + o[1] * o[1] > R2) continue;
      const c = this.world.getChunk(pcx + o[0], pcz + o[1]);
      if (!c || (c.meshed && !c.dirty)) continue;
      if (!this.world.has(c.cx + 1, c.cz) || !this.world.has(c.cx - 1, c.cz) || !this.world.has(c.cx, c.cz + 1) || !this.world.has(c.cx, c.cz - 1)) continue;
      this.buildMesh(c);
      built++;
      if (performance.now() - t1 > budget) break;
    }
    // loading estimate for the first seconds
    let ready = 0;
    let need = 0;
    for (const o of this.offsets) {
      if (o[0] * o[0] + o[1] * o[1] > 9) continue;
      need++;
      const c = this.world.getChunk(pcx + o[0], pcz + o[1]);
      if (c && c.meshed) ready++;
    }
    this.loading = need ? ready / need : 1;
    if (this.frame % 90 === 0) {
      const lim = this.R + 3;
      const rm: Chunk[] = [];
      this.world.chunks.forEach((c) => {
        if (Math.abs(c.cx - pcx) > lim || Math.abs(c.cz - pcz) > lim) rm.push(c);
      });
      for (const c of rm) this.disposeChunk(c);
    }
    void built;
  }

  // ------------------------------------------------------------ input
  private setupInput() {
    const kd = (e: Event) => {
      const ev = e as KeyboardEvent;
      if (this.paused) return;
      const k = ev.code;
      this.keys.add(k);
      if (k.startsWith("Digit")) {
        const n = parseInt(k.slice(5), 10);
        if (n >= 1 && n <= 9) this.inv.sel = n - 1;
      }
      if (k === "Space" || k.startsWith("Arrow")) ev.preventDefault();
    };
    const ku = (e: Event) => {
      this.keys.delete((e as KeyboardEvent).code);
    };
    this.addL(window, "keydown", kd);
    this.addL(window, "keyup", ku);
    this.addL(window, "blur", () => this.keys.clear());
    this.addL(this.canvas, "mousedown", ((e: MouseEvent) => {
      if (this.touch || this.paused) return;
      if (!this.locked) {
        this.canvas.requestPointerLock?.();
        return;
      }
      if (e.button === 0) this.input.breakHeld = true;
      if (e.button === 2) {
        this.input.useHeld = true;
        this.input.usePressed = true;
      }
    }) as EventListener);
    this.addL(window, "mouseup", ((e: MouseEvent) => {
      if (e.button === 0) this.input.breakHeld = false;
      if (e.button === 2) this.input.useHeld = false;
    }) as EventListener);
    this.addL(this.canvas, "contextmenu", ((e: Event) => e.preventDefault()) as EventListener);
    this.addL(document, "pointerlockchange", (() => {
      this.locked = document.pointerLockElement === this.canvas;
      if (!this.locked) {
        this.input.breakHeld = false;
        this.input.useHeld = false;
      }
    }) as EventListener);
    this.addL(document, "mousemove", ((e: MouseEvent) => {
      if (!this.locked || this.paused) return;
      this.look(e.movementX, e.movementY, 0.0022);
    }) as EventListener);
    this.addL(this.canvas, "wheel", ((e: WheelEvent) => {
      if (this.paused) return;
      this.inv.sel = (this.inv.sel + (e.deltaY > 0 ? 1 : 8)) % 9;
    }) as EventListener);
  }

  look(dx: number, dy: number, sens: number) {
    this.yaw -= dx * sens;
    this.pitch -= dy * sens;
    this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch));
  }
  setStick(x: number, y: number) {
    this.input.js = x;
    this.input.jf = y;
  }
  releasePointer() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  // ------------------------------------------------------------ raycasting
  raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, liquids = false) {
    let x = Math.floor(ox);
    let y = Math.floor(oy);
    let z = Math.floor(oz);
    const sx = dx > 0 ? 1 : -1;
    const sy = dy > 0 ? 1 : -1;
    const sz = dz > 0 ? 1 : -1;
    const tdx = dx !== 0 ? Math.abs(1 / dx) : Infinity;
    const tdy = dy !== 0 ? Math.abs(1 / dy) : Infinity;
    const tdz = dz !== 0 ? Math.abs(1 / dz) : Infinity;
    let tmx = dx !== 0 ? (dx > 0 ? x + 1 - ox : ox - x) * tdx : Infinity;
    let tmy = dy !== 0 ? (dy > 0 ? y + 1 - oy : oy - y) * tdy : Infinity;
    let tmz = dz !== 0 ? (dz > 0 ? z + 1 - oz : oz - z) * tdz : Infinity;
    let nx = 0;
    let ny = 0;
    let nz = 0;
    let t = 0;
    for (let i = 0; i < 80; i++) {
      const b = this.world.getBlock(x, y, z);
      if (b !== B.AIR && (liquids || !BLOCKS[b].liquid)) return { x, y, z, nx, ny, nz, b, dist: t };
      if (tmx < tmy && tmx < tmz) {
        t = tmx;
        tmx += tdx;
        x += sx;
        nx = -sx;
        ny = 0;
        nz = 0;
      } else if (tmy < tmz) {
        t = tmy;
        tmy += tdy;
        y += sy;
        nx = 0;
        ny = -sy;
        nz = 0;
      } else {
        t = tmz;
        tmz += tdz;
        z += sz;
        nx = 0;
        ny = 0;
        nz = -sz;
      }
      if (t > max) return null;
    }
    return null;
  }

  private raycastMobs(o: THREE.Vector3, d: THREE.Vector3, reach: number): { mob: Mob; dist: number } | null {
    let best: { mob: Mob; dist: number } | null = null;
    this.mobs.forEach((m) => {
      if (m.dead || m.kind === "fb" || m.kind === "arrow") return;
      const info = MOB_INFO[m.kind];
      const dragon = m.kind === "dragon";
      const cx = m.body.x;
      const cy = m.body.y + (dragon ? 2.9 : info.h / 2);
      const cz = m.body.z;
      const r = dragon ? 3.9 : Math.max(info.w * 0.75, info.h * 0.55);
      const ox = cx - o.x;
      const oy = cy - o.y;
      const oz = cz - o.z;
      const tca = ox * d.x + oy * d.y + oz * d.z;
      if (tca < 0) return;
      const d2 = ox * ox + oy * oy + oz * oz - tca * tca;
      if (d2 > r * r) return;
      const t = tca - Math.sqrt(r * r - d2);
      if (t > reach + (dragon ? 2 : 0)) return;
      if (!best || t < best.dist) best = { mob: m, dist: Math.max(0, t) };
    });
    return best;
  }

  // ------------------------------------------------------------ inventory API
  selectSlot(i: number) {
    this.inv.sel = Math.max(0, Math.min(8, i));
  }
  swapSlots(a: number, b: number) {
    this.inv.swap(a, b);
  }
  craft(i: number) {
    const r = RECIPES[i];
    if (!r) return;
    if (this.inv.craft(r)) this.toast("Đã chế tạo: " + itemDef(r.out).name + " ×" + r.n);
  }
  dropSlot(i: number) {
    this.inv.slots[i] = null;
  }
  giveItems(items: [number, number][], from?: string) {
    const parts: string[] = [];
    for (const [id, n] of items) {
      this.inv.add(id, n);
      parts.push(itemDef(id).name + " ×" + n);
    }
    if (parts.length) this.toast((from ? from + ": " : "Nhận được ") + parts.join(", "));
  }

  // ------------------------------------------------------------ world edits
  editBlock(x: number, y: number, z: number, b: number) {
    this.world.setBlock(x, y, z, b, true);
    if (this.net) this.outEv.push({ t: "b", x, y, z, b });
  }

  private applyLog(log: Record<string, unknown>[], self?: string) {
    for (const e of log) {
      if (self && e.p === self) continue;
      if (e.t === "b") this.world.setBlock(e.x as number, e.y as number, e.z as number, e.b as number, true);
      else if (e.t === "k") this.killed.add(e.key as string);
      else if (e.t === "c") this.chat.push(`${e.n}: ${e.m}`);
    }
    if (this.chat.length > 6) this.chat = this.chat.slice(-6);
  }

  sendChat(msg: string) {
    const m = msg.trim().slice(0, 100);
    if (!m) return;
    if (this.net) this.outEv.push({ t: "c", m });
    this.chat.push(`${this.net?.name ?? "Bạn"}: ${m}`);
    if (this.chat.length > 6) this.chat = this.chat.slice(-6);
  }

  // ------------------------------------------------------------ damage
  hurtPlayer(dmg: number, fx: number, fz: number) {
    if (this.dead || this.invul > 0) return;
    const a = this.inv.armor();
    const d = Math.max(0.5, dmg * (1 - a));
    this.hp -= d;
    this.invul = 0.45;
    this.damageFlash = 1;
    const dx = this.p.x - fx;
    const dz = this.p.z - fz;
    const l = Math.hypot(dx, dz) || 1;
    this.p.vx += (dx / l) * 6;
    this.p.vz += (dz / l) * 6;
    this.p.vy = Math.max(this.p.vy, 4.5);
    if (this.hp <= 0) {
      this.hp = 0;
      this.dead = true;
      this.releasePointer();
      this.input.breakHeld = false;
      this.input.useHeld = false;
    }
  }

  respawn() {
    this.dead = false;
    this.world.ensure(Math.floor(this.spawn.x) >> 4, Math.floor(this.spawn.z) >> 4);
    this.hp = 20;
    this.hunger = 14;
    this.thirst = 14;
    this.p.x = this.spawn.x;
    this.p.y = this.safeY(this.spawn.x, this.spawn.z, this.world.terrain.height(Math.floor(this.spawn.x), Math.floor(this.spawn.z)) + 2);
    this.p.z = this.spawn.z;
    this.p.vx = this.p.vy = this.p.vz = 0;
    this.invul = 3;
    this.toast("Bạn đã hồi sinh tại điểm xuất phát.");
  }

  private damageMob(m: Mob, dmg: number, killer: string, fromX: number, fromZ: number) {
    if (m.dead || m.kind === "fb" || m.kind === "arrow") return;
    m.hp -= dmg;
    m.hurt = 0.3;
    if (!MOB_INFO[m.kind].hostile) m.flee = 5;
    if (m.kind !== "dragon") {
      const dx = m.body.x - fromX;
      const dz = m.body.z - fromZ;
      const l = Math.hypot(dx, dz) || 1;
      const k = m.kind === "ogre" ? 3 : 6;
      m.body.vx += (dx / l) * k;
      m.body.vz += (dz / l) * k;
      m.body.vy = 4;
    }
    this.spawnParticles(m.body.x, m.body.y + MOB_INFO[m.kind].h * 0.6, m.body.z, new THREE.Color(0.7, 0.05, 0.05), 6, 3);
    if (m.hp <= 0) {
      m.dead = true;
      const drops = this.rollDrops(m);
      if (killer === "me") this.giveItems(drops);
      else if (this.net) this.outEv.push({ t: "g", to: killer, items: drops });
      if (m.kind === "dragon") {
        if (m.lair) {
          this.killed.add(m.lair);
          if (this.net) this.outEv.push({ t: "k", key: m.lair });
        }
        this.toast(`🐉 ${DRAGON_NAMES[m.variant % 3]} đã bị hạ gục!`);
      }
    }
  }

  private rollDrops(m: Mob): [number, number][] {
    const r = Math.random;
    const out: [number, number][] = [];
    switch (m.kind) {
      case "zombie":
        if (r() < 0.6) out.push([I.MEAT, 1]);
        if (r() < 0.2) out.push([I.IRON, 1]);
        break;
      case "skeleton":
        out.push([I.ARROW, 2 + Math.floor(r() * 4)]);
        if (r() < 0.4) out.push([I.STICK, 2]);
        break;
      case "spider":
        if (r() < 0.5) out.push([I.COAL, 1]);
        break;
      case "ogre":
        out.push([I.IRON, 2 + Math.floor(r() * 3)], [I.MEAT, 2]);
        if (r() < 0.3) out.push([I.DIAMOND, 1]);
        if (r() < 0.4) out.push([I.POTION, 1]);
        break;
      case "cow":
        out.push([I.MEAT, 2 + Math.floor(r() * 2)]);
        break;
      case "pig":
        out.push([I.MEAT, 2]);
        break;
      case "dragon":
        out.push([I.DBONE, 3 + Math.floor(r() * 3)], [m.variant === 0 ? I.SCALE : m.variant === 1 ? I.SCALE_ICE : I.SCALE_LIGHT, 4 + Math.floor(r() * 4)], [I.DIAMOND, 2 + Math.floor(r() * 3)], [I.POTION, 2], [I.IRON, 4]);
        break;
      default:
        break;
    }
    return out;
  }

  // ------------------------------------------------------------ particles
  spawnParticles(x: number, y: number, z: number, color: THREE.Color, n: number, speed: number, size = 0.13) {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.life > 0) continue;
      p.life = 0.5 + Math.random() * 0.6;
      p.mesh.visible = true;
      p.mesh.position.set(x + (Math.random() - 0.5) * 0.6, y + (Math.random() - 0.5) * 0.6, z + (Math.random() - 0.5) * 0.6);
      const s = size * (0.6 + Math.random() * 0.8);
      p.mesh.scale.set(s, s, s);
      (p.mesh.material as THREE.MeshBasicMaterial).color.copy(color);
      p.vx = (Math.random() - 0.5) * speed * 2;
      p.vy = Math.random() * speed * 1.4;
      p.vz = (Math.random() - 0.5) * speed * 2;
      if (++spawned >= n) break;
    }
  }

  private updateParticles(dt: number) {
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vy -= 18 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
    }
  }

  // ------------------------------------------------------------ mob context
  private makeCtx(): MobCtx {
    const self = this;
    return {
      world: this.world,
      targets: this.targets(),
      time: performance.now() / 1000,
      hurt(t: Target, dmg: number, fx: number, fz: number) {
        if (t.id === "me") self.hurtPlayer(dmg, fx, fz);
        else if (self.net) self.outEv.push({ t: "h", to: t.id, d: dmg, x: fx, z: fz });
      },
      shoot(kind, variant, x, y, z, vx, vy, vz, dmg) {
        const m = makeMob(self.nextId++, kind, variant, x, y, z);
        m.body.vx = vx;
        m.body.vy = vy;
        m.body.vz = vz;
        m.dmg = dmg;
        self.addMob(m);
      },
      explode(x, y, z, r, variant, dmg) {
        self.explode(x, y, z, r, variant, dmg);
      },
    };
  }

  private targets(): Target[] {
    const t: Target[] = [];
    if (!this.dead) t.push({ id: "me", x: this.p.x, y: this.p.y, z: this.p.z });
    this.remote.forEach((r) => {
      if (r.hp > 0) t.push({ id: r.id, x: r.x, y: r.y, z: r.z });
    });
    return t;
  }

  addMob(m: Mob) {
    this.mobs.set(m.id, m);
    this.scene.add(m.model.root);
    syncModel(m, performance.now() / 1000);
  }

  private removeMob(m: Mob) {
    this.scene.remove(m.model.root);
    m.model.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && (mesh.material as THREE.Material).type === "MeshBasicMaterial") (mesh.material as THREE.Material).dispose();
    });
    this.mobs.delete(m.id);
  }

  private explode(x: number, y: number, z: number, r: number, variant: number, dmg: number) {
    const cols = [new THREE.Color(1, 0.5, 0.1), new THREE.Color(0.6, 0.85, 1), new THREE.Color(0.8, 0.6, 1)];
    this.spawnParticles(x, y, z, cols[variant % 3], 24, 7, 0.35);
    const reach = r + 2.5;
    const ctx = this.targets();
    for (const t of ctx) {
      const d = Math.hypot(t.x - x, t.y + 0.9 - y, t.z - z);
      if (d < reach) {
        const dd = dmg * (1 - d / reach);
        if (t.id === "me") this.hurtPlayer(dd, x, z);
        else if (this.net) this.outEv.push({ t: "h", to: t.id, d: dd, x, z });
      }
    }
    if (variant === 0 && this.auth) {
      const ri = Math.ceil(r);
      let n = 0;
      for (let dx = -ri; dx <= ri; dx++) {
        for (let dy = -ri; dy <= ri; dy++) {
          for (let dz = -ri; dz <= ri; dz++) {
            if (dx * dx + dy * dy + dz * dz > r * r) continue;
            const bx = Math.floor(x) + dx;
            const by = Math.floor(y) + dy;
            const bz = Math.floor(z) + dz;
            const b = this.world.getBlock(bx, by, bz);
            if (b === B.AIR || b === B.BEDROCK || b === B.OBSIDIAN || b === B.WATER || b === B.CHEST) continue;
            if (n++ > 70) continue;
            this.editBlock(bx, by, bz, B.AIR);
          }
        }
      }
    }
  }

  // ------------------------------------------------------------ main loop
  private loop = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (dt > 0.1) dt = 0.1;
    this.frame++;
    this.fpsAcc += dt;
    this.fpsN++;
    if (this.fpsAcc >= 1) {
      this.fps = Math.round(this.fpsN / this.fpsAcc);
      if (this.fps < 24 && this.frame > 240 && this.quality !== "low") this.lowFpsTime++;
      else this.lowFpsTime = Math.max(0, this.lowFpsTime - 1);
      if (this.lowFpsTime >= 4) {
        const nq: Quality = this.quality === "high" ? "med" : "low";
        this.applyQuality(nq);
        this.toast("FPS thấp - tự động giảm đồ họa xuống: " + (nq === "med" ? "Trung bình" : "Thấp"));
        this.lowFpsTime = 0;
      }
      this.fpsAcc = 0;
      this.fpsN = 0;
    }
    this.update(dt);
    this.render(dt);
  };

  private update(dt: number) {
    this.updatePlayer(dt);
    this.updateInteraction(dt);
    this.streamChunks();
    this.updateMobs(dt);
    this.updateArrows(dt);
    this.updateRemote(dt);
    this.updateParticles(dt);
    this.survival(dt);
    if (this.auth) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = 1.4;
        this.spawnMobs();
      }
      this.lairTimer -= dt;
      if (this.lairTimer <= 0) {
        this.lairTimer = 2.5;
        this.checkLairs();
      }
    }
    this.nearTimer -= dt;
    if (this.nearTimer <= 0) {
      this.nearTimer = 1.5;
      this.findNearest();
    }
    this.netTick(dt);
    for (const t of this.toasts) t.t -= dt;
    this.toasts = this.toasts.filter((t) => t.t > 0);
    this.invul = Math.max(0, this.invul - dt);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
    this.saveTimer += dt;
    if (this.saveTimer > 25) {
      this.saveTimer = 0;
      this.save();
    }
    this.hudTimer -= dt;
    if (this.hudTimer <= 0) {
      this.hudTimer = 0.1;
      this.opts.onHud(this.getHud());
    }
  }

  // ------------------------------------------------------------ player
  private updatePlayer(dt: number) {
    const p = this.p;
    const inp = this.input;
    if (this.dead || this.paused) {
      inp.usePressed = false;
    }
    const k = this.keys;
    const kf = (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0);
    const ks = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
    let fwd = this.dead || this.paused ? 0 : kf + inp.jf;
    let str = this.dead || this.paused ? 0 : ks + inp.js;
    const len = Math.hypot(fwd, str);
    if (len > 1) {
      fwd /= len;
      str /= len;
    }
    const wantSprint = (k.has("ShiftLeft") || k.has("ControlLeft") || this.sprintToggle) && fwd > 0.3;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const wx = fwd * -sin + str * cos;
    const wz = fwd * -cos + str * -sin;
    let speed = wantSprint && this.hunger > 3 ? 6.2 : 4.2;
    if (p.inWater) speed *= 0.55;
    if (this.hunger <= 0 || this.thirst <= 0) speed *= 0.8;
    const ac = p.onGround ? 14 : p.inWater ? 6 : 3.5;
    const kk = Math.min(1, dt * ac);
    p.vx += (wx * speed - p.vx) * kk;
    p.vz += (wz * speed - p.vz) * kk;
    const jumpWanted = !this.dead && !this.paused && (k.has("Space") || inp.jump);
    if (p.inWater) {
      if (jumpWanted) p.vy = Math.min(p.vy + 30 * dt, 4);
      else p.vy = Math.max(p.vy - 10 * dt, -2.5);
    } else {
      p.vy -= 26 * dt;
      if (p.vy < -55) p.vy = -55;
      if (jumpWanted && p.onGround) p.vy = 8.6;
    }
    const maxv = Math.max(Math.abs(p.vx), Math.abs(p.vy), Math.abs(p.vz));
    const steps = Math.max(1, Math.ceil((maxv * dt) / 0.35));
    const sdt = dt / steps;
    let impact = 0;
    for (let i = 0; i < steps; i++) impact = Math.max(impact, moveBody(this.world, p, sdt));
    if (impact > 12.8 && !p.inWater) {
      const d = Math.floor((impact - 12.5) * 0.85);
      if (d > 0 && !this.dead) this.hurtPlayer(d, p.x, p.z);
    }
    if (p.y < -30) {
      p.y = this.spawn.y + 5;
      p.vy = 0;
    }
    const speedH = Math.hypot(p.vx, p.vz);
    if (p.onGround && speedH > 1) this.bob += dt * speedH * 1.8;
    // fov
    const tf = this.fov + (wantSprint && speedH > 4.5 ? 8 : 0);
    this.fovCur += (tf - this.fovCur) * Math.min(1, dt * 8);
    if (Math.abs(this.camera.fov - this.fovCur) > 0.05) {
      this.camera.fov = this.fovCur;
      this.camera.updateProjectionMatrix();
    }
  }

  private eye(): THREE.Vector3 {
    return this.tmpV.set(this.p.x, this.p.y + 1.62, this.p.z);
  }

  // ------------------------------------------------------------ interaction
  private updateInteraction(dt: number) {
    this.atkCd -= dt;
    this.useCd -= dt;
    this.swing = Math.max(0, this.swing - dt * 4);
    if (this.dead || this.paused) {
      this.highlight.visible = false;
      this.crack.visible = false;
      this.mining.active = false;
      this.mining.p = 0;
      return;
    }
    const e = this.eye().clone();
    const cp = Math.cos(this.pitch);
    const d = new THREE.Vector3(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
    const tb = this.raycast(e.x, e.y, e.z, d.x, d.y, d.z, 5.6);
    const tm = this.raycastMobs(e, d, 4.4);
    this.targetBlock = tb;
    this.targetMob = tm && (!tb || tm.dist <= tb.dist + 0.3) ? tm.mob : null;
    const held = this.inv.held();
    const hd = held ? itemDef(held.id) : null;

    if (tb && !this.targetMob) {
      this.highlight.visible = true;
      this.highlight.position.set(tb.x + 0.5, tb.y + 0.5, tb.z + 0.5);
    } else this.highlight.visible = false;

    // attack / mine
    if (this.input.breakHeld) {
      if (this.targetMob) {
        this.mining.active = false;
        this.mining.p = 0;
        this.crack.visible = false;
        if (this.atkCd <= 0) {
          this.atkCd = 0.45;
          this.swing = 1;
          let dmg = 1.5;
          if (hd?.kind === "sword") dmg = hd.dmg ?? 4;
          else if (hd?.kind === "pick") dmg = 2.5;
          if (this.p.vy < -1 && !this.p.onGround) dmg *= 1.35;
          const m = this.targetMob;
          if (this.auth) this.damageMob(m, dmg, "me", this.p.x, this.p.z);
          else {
            this.outEv.push({ t: "a", mob: m.id, d: dmg, x: this.p.x, z: this.p.z });
            this.spawnParticles(m.body.x, m.body.y + MOB_INFO[m.kind].h * 0.6, m.body.z, new THREE.Color(0.7, 0.05, 0.05), 5, 3);
          }
        }
      } else if (tb && BLOCKS[tb.b].hard >= 0) {
        const m = this.mining;
        if (!m.active || m.x !== tb.x || m.y !== tb.y || m.z !== tb.z) {
          m.active = true;
          m.x = tb.x;
          m.y = tb.y;
          m.z = tb.z;
          m.p = 0;
        }
        const def = BLOCKS[tb.b];
        let mult = 1;
        if (hd?.kind === "pick") mult = def.pick ? hd.speed ?? 1 : 1 + ((hd.speed ?? 1) - 1) * 0.3;
        m.p += (dt * mult) / Math.max(0.05, def.hard);
        this.swing = Math.max(this.swing, 0.6 + 0.4 * Math.sin(performance.now() / 70));
        if (Math.floor(performance.now() / 150) % 2 === 0) this.spawnParticles(tb.x + 0.5 + tb.nx * 0.5, tb.y + 0.5 + tb.ny * 0.5, tb.z + 0.5 + tb.nz * 0.5, this.blockColor(tb.b), 1, 2, 0.1);
        this.crack.visible = true;
        this.crack.position.set(tb.x + 0.5, tb.y + 0.5, tb.z + 0.5);
        (this.crack.material as THREE.MeshBasicMaterial).opacity = Math.min(0.6, m.p * 0.6);
        if (m.p >= 1) {
          this.breakBlock(tb.x, tb.y, tb.z, tb.b, hd?.tier ?? -1, hd?.kind === "pick");
          m.p = 0;
          m.active = false;
          this.crack.visible = false;
        }
      } else {
        this.mining.active = false;
        this.mining.p = 0;
        this.crack.visible = false;
      }
    } else {
      this.mining.active = false;
      this.mining.p = 0;
      this.crack.visible = false;
    }

    // use
    let use = this.input.usePressed;
    this.input.usePressed = false;
    if (!use && this.input.useHeld && this.useCd <= 0 && held && itemDef(held.id).kind === "block") use = true;
    if (use && this.useCd <= 0) this.useItem(e, d, held);
  }

  private breakBlock(x: number, y: number, z: number, b: number, tier: number, pickHeld: boolean) {
    const def = BLOCKS[b];
    this.editBlock(x, y, z, B.AIR);
    this.spawnParticles(x + 0.5, y + 0.5, z + 0.5, this.blockColor(b), 10, 3.5);
    if (b === B.CHEST) {
      return;
    }
    if (def.need !== undefined && (!pickHeld || tier < def.need)) {
      this.toast("Cần cuốc tốt hơn để thu hoạch " + def.name);
      return;
    }
    let drop = def.drop === undefined ? b : def.drop;
    if (b === B.LEAVES || b === B.SPRUCE) {
      drop = Math.random() < 0.08 ? I.APPLE : Math.random() < 0.05 ? I.STICK : 0;
    }
    if (drop) this.inv.add(drop, 1);
  }

  private useItem(e: THREE.Vector3, d: THREE.Vector3, held: Slot | null) {
    const tb = this.targetBlock;
    // chest
    if (tb && tb.b === B.CHEST && !this.targetMob) {
      this.useCd = 0.3;
      this.openChest(tb.x, tb.y, tb.z);
      return;
    }
    const def = held ? itemDef(held.id) : null;
    if (def?.kind === "food" && held) {
      if (this.hunger < 20) {
        this.hunger = Math.min(20, this.hunger + (def.food ?? 3));
        this.inv.consumeHeld();
        this.useCd = 0.6;
        this.swing = 1;
      } else this.toast("Bạn chưa đói.");
      return;
    }
    if (def?.kind === "potion" && held) {
      this.hp = Math.min(20, this.hp + 12);
      this.inv.consumeHeld();
      this.useCd = 0.6;
      return;
    }
    if (def?.kind === "bow") {
      if (this.inv.count(I.ARROW) <= 0) {
        this.toast("Hết mũi tên!");
        this.useCd = 0.4;
        return;
      }
      this.inv.remove(I.ARROW, 1);
      const m = createModel("arrow");
      this.scene.add(m.root);
      const sp = 38;
      this.arrows.push({ model: m, x: e.x + d.x * 0.5, y: e.y + d.y * 0.5 - 0.1, z: e.z + d.z * 0.5, vx: d.x * sp + this.p.vx, vy: d.y * sp, vz: d.z * sp + this.p.vz, life: 4 });
      this.useCd = 0.65;
      this.swing = 1;
      return;
    }
    if (def?.kind === "block" && held) {
      if (tb) {
        const px = tb.x + tb.nx;
        const py = tb.y + tb.ny;
        const pz = tb.z + tb.nz;
        const cur = this.world.getBlock(px, py, pz);
        if (cur !== B.AIR && !BLOCKS[cur].liquid) return;
        // don't place inside the player
        const hw = 0.3;
        if (px + 1 > this.p.x - hw && px < this.p.x + hw && pz + 1 > this.p.z - hw && pz < this.p.z + hw && py + 1 > this.p.y && py < this.p.y + 1.8 && BLOCKS[held.id].solid) return;
        this.editBlock(px, py, pz, held.id);
        this.inv.consumeHeld();
        this.useCd = 0.2;
        this.swing = 1;
        return;
      }
    }
    // drink
    const wt = this.raycast(e.x, e.y, e.z, d.x, d.y, d.z, 4.2, true);
    if (wt && wt.b === B.WATER) {
      this.thirst = Math.min(20, this.thirst + 5);
      this.useCd = 0.5;
      this.swing = 1;
      this.spawnParticles(wt.x + 0.5, wt.y + 0.9, wt.z + 0.5, new THREE.Color(0.2, 0.5, 0.9), 6, 2);
      return;
    }
  }

  private openChest(x: number, y: number, z: number) {
    let tier = 0;
    const near = this.world.structs.near(x, z, 45);
    for (const s of near) {
      if (["tower", "castle", "lair", "wizard"].includes(s.type)) tier = Math.max(tier, 2);
      else if (["crypt", "ruins", "bones"].includes(s.type)) tier = Math.max(tier, 1);
    }
    const rnd = mulberry32(Math.floor(hash3(this.world.seed, x, y, z) * 1e9));
    const loot = rollLoot(rnd, tier);
    this.editBlock(x, y, z, B.AIR);
    this.spawnParticles(x + 0.5, y + 0.8, z + 0.5, new THREE.Color(1, 0.8, 0.3), 14, 3, 0.15);
    this.giveItems(loot, "Rương");
  }

  private updateArrows(dt: number) {
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i];
      a.life -= dt;
      a.vy -= 14 * dt;
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.z += a.vz * dt;
      a.model.root.position.set(a.x, a.y, a.z);
      a.model.root.rotation.order = "YXZ";
      a.model.root.rotation.set(-Math.atan2(a.vy, Math.hypot(a.vx, a.vz)), Math.atan2(a.vx, a.vz), 0);
      let hit = a.life <= 0 || this.world.solidAt(Math.floor(a.x), Math.floor(a.y), Math.floor(a.z));
      if (!hit) {
        this.mobs.forEach((m) => {
          if (hit || m.dead || m.kind === "fb" || m.kind === "arrow") return;
          const info = MOB_INFO[m.kind];
          const dragon = m.kind === "dragon";
          const cy = m.body.y + (dragon ? 2.9 : info.h / 2);
          const r = dragon ? 3.9 : Math.max(info.w * 0.75, info.h * 0.55);
          const dx = a.x - m.body.x;
          const dy = a.y - cy;
          const dz = a.z - m.body.z;
          if (dx * dx + dy * dy + dz * dz < r * r) {
            hit = true;
            const dmg = 8;
            if (this.auth) this.damageMob(m, dmg, "me", a.x - a.vx, a.z - a.vz);
            else this.outEv.push({ t: "a", mob: m.id, d: dmg, x: a.x - a.vx, z: a.z - a.vz });
          }
        });
      }
      if (hit) {
        this.scene.remove(a.model.root);
        this.arrows.splice(i, 1);
      }
    }
  }

  // ------------------------------------------------------------ mobs
  private updateMobs(dt: number) {
    const time = performance.now() / 1000;
    if (this.auth) {
      const ctx = this.makeCtx();
      const list = Array.from(this.mobs.values());
      for (const m of list) {
        if (m.remote) {
          m.dead = true;
        } else updateMob(m, dt, ctx);
        if (m.dead) {
          this.removeMob(m);
          continue;
        }
        syncModel(m, time);
      }
      // despawn far mobs
      if (this.frame % 60 === 0) {
        const tg = ctx.targets;
        this.mobs.forEach((m) => {
          if (m.kind === "fb" || m.kind === "arrow") return;
          let dmin = Infinity;
          for (const t of tg) dmin = Math.min(dmin, Math.hypot(t.x - m.body.x, t.z - m.body.z));
          if (tg.length === 0) dmin = 0;
          const lim = m.kind === "dragon" ? 230 : 110;
          if (dmin > lim) m.dead = true;
        });
      }
    } else {
      this.mobs.forEach((m) => {
        if (!m.remote) {
          m.dead = true;
          this.removeMob(m);
          return;
        }
        const k = Math.min(1, dt * 9);
        const ox = m.body.x;
        const oz = m.body.z;
        m.body.x += (m.tx - m.body.x) * k;
        m.body.y += (m.ty - m.body.y) * k;
        m.body.z += (m.tz - m.body.z) * k;
        let dy = m.tyaw - m.yaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        m.yaw += dy * k;
        m.speedAnim = Math.hypot(m.body.x - ox, m.body.z - oz) / Math.max(dt, 0.001);
        m.atk = Math.max(0, m.atk - dt * 2);
        m.body.vy = (m.ty - m.body.y) * 2;
        syncModel(m, time);
      });
    }
  }

  private spawnMobs() {
    const tg = this.targets();
    if (!tg.length) return;
    let hostile = 0;
    let passive = 0;
    this.mobs.forEach((m) => {
      if (m.kind === "fb" || m.kind === "arrow" || m.kind === "dragon") return;
      if (MOB_INFO[m.kind].hostile) hostile++;
      else passive++;
    });
    const cap = 10 + tg.length * 4;
    const t = tg[Math.floor(Math.random() * tg.length)];
    const night = this.env.elevation < 0.08;
    // surface
    const a = Math.random() * Math.PI * 2;
    const dist = 24 + Math.random() * 22;
    const x = Math.floor(t.x + Math.cos(a) * dist);
    const z = Math.floor(t.z + Math.sin(a) * dist);
    const top = this.world.topAt(x, z);
    if (top > 0) {
      const y = top + 1;
      const free = !this.world.solidAt(x, y, z) && !this.world.solidAt(x, y + 1, z) && this.world.getBlock(x, y - 1, z) !== B.WATER && this.world.getBlock(x, y, z) !== B.WATER;
      if (free) {
        const biome = this.world.terrain.biome(x, z, this.world.terrain.height(x, z));
        if (night && hostile < cap) {
          const r = Math.random();
          const kind: MobKind = r < 0.42 ? "zombie" : r < 0.7 ? "skeleton" : r < 0.9 ? "spider" : "ogre";
          this.addMob(makeMob(this.nextId++, kind, 0, x + 0.5, y, z + 0.5));
        } else if (!night && hostile < Math.floor(cap / 3) && Math.random() < 0.1 && (biome === "forest" || biome === "mountain" || biome === "snow")) {
          this.addMob(makeMob(this.nextId++, Math.random() < 0.5 ? "ogre" : "spider", 0, x + 0.5, y, z + 0.5));
        } else if (!night && passive < 10 && (biome === "plains" || biome === "forest") && this.world.getBlock(x, y - 1, z) === B.GRASS) {
          this.addMob(makeMob(this.nextId++, Math.random() < 0.5 ? "cow" : "pig", 0, x + 0.5, y, z + 0.5));
        }
      }
    }
    // caves / dungeons
    if (hostile < cap && Math.random() < 0.6) {
      const cx = Math.floor(t.x + (Math.random() - 0.5) * 36);
      const cz = Math.floor(t.z + (Math.random() - 0.5) * 36);
      const cy = Math.floor(t.y + (Math.random() - 0.7) * 22);
      const top2 = this.world.topAt(cx, cz);
      if (top2 > cy + 4 && cy > 3) {
        const dd = Math.hypot(cx - t.x, cz - t.z);
        if (dd > 12 && !this.world.solidAt(cx, cy, cz) && !this.world.solidAt(cx, cy + 1, cz) && this.world.solidAt(cx, cy - 1, cz) && this.world.getBlock(cx, cy, cz) === B.AIR) {
          const r = Math.random();
          const kind: MobKind = r < 0.45 ? "skeleton" : r < 0.8 ? "zombie" : r < 0.95 ? "spider" : "ogre";
          this.addMob(makeMob(this.nextId++, kind, 0, cx + 0.5, cy, cz + 0.5));
        }
      }
    }
  }

  private checkLairs() {
    const tg = this.targets();
    for (const t of tg) {
      const near = this.world.structs.near(t.x, t.z, 120);
      for (const s of near) {
        if (s.type !== "lair" || this.killed.has(s.key)) continue;
        let exists = false;
        this.mobs.forEach((m) => {
          if (m.lair === s.key) exists = true;
        });
        if (exists) continue;
        const m = makeMob(this.nextId++, "dragon", s.variant, s.x + 0.5, s.gy + 12, s.z + 0.5);
        m.lair = s.key;
        m.homeX = s.x;
        m.homeZ = s.z;
        this.addMob(m);
        this.toast(`🐉 ${DRAGON_NAMES[s.variant % 3]} đã thức giấc gần đây!`);
      }
    }
  }

  private findNearest() {
    const near = this.world.structs.near(this.p.x, this.p.z, 320);
    let best: { name: string; dist: number; bearing: number } | null = null;
    for (const s of near) {
      if (s.type === "lair" && this.killed.has(s.key)) continue;
      const dx = s.x - this.p.x;
      const dz = s.z - this.p.z;
      const dist = Math.hypot(dx, dz);
      if (!best || dist < best.dist) best = { name: STRUCT_NAMES[s.type], dist, bearing: Math.atan2(dx, -dz) };
    }
    this.nearest = best ? { ...best, rel: 0 } : null;
    if (this.nearest) this.nearest.bearing = best!.bearing;
  }

  // ------------------------------------------------------------ remote players
  private updateRemote(dt: number) {
    const time = performance.now() / 1000;
    this.remote.forEach((r) => {
      const k = Math.min(1, dt * 10);
      const ox = r.x;
      const oz = r.z;
      r.x += (r.tx - r.x) * k;
      r.y += (r.ty - r.y) * k;
      r.z += (r.tz - r.z) * k;
      let d = r.tyaw - r.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      r.yaw += d * k;
      r.speed = Math.hypot(r.x - ox, r.z - oz) / Math.max(dt, 0.001);
      r.model.root.position.set(r.x, r.y, r.z);
      r.model.root.rotation.y = r.yaw + Math.PI;
      r.tag.position.set(r.x, r.y + 2.3, r.z);
      animateModel(r.model, time, r.speed, 0);
    });
  }

  // ------------------------------------------------------------ survival
  private survival(dt: number) {
    if (this.dead) return;
    this.survTimer += dt;
    // continuous drains
    const sprinting = Math.hypot(this.p.vx, this.p.vz) > 5;
    const biome = this.world.terrain.biome(Math.floor(this.p.x), Math.floor(this.p.z));
    const day = this.env.elevation > 0.05;
    const hot = biome === "desert" && day && this.inv.armor() < 0.5;
    const cold = (biome === "snow" || (biome === "mountain" && this.p.y > 72)) && (!day || this.p.y > 72) && this.inv.armor() <= 0;
    this.tempLabel = hot ? "Nóng bức" : cold ? "Lạnh buốt" : biome === "snow" ? "Se lạnh" : biome === "desert" ? "Oi nóng" : "Dễ chịu";
    this.hunger -= dt * (sprinting ? 0.045 : 0.014);
    this.thirst -= dt * ((sprinting ? 0.06 : 0.02) * (hot ? 2.6 : 1));
    this.hunger = Math.max(0, this.hunger);
    this.thirst = Math.max(0, this.thirst);
    if (this.survTimer >= 3) {
      this.survTimer = 0;
      if (this.hunger <= 0 || this.thirst <= 0) this.hurtPlayer(1, this.p.x, this.p.z);
      else if (this.hp < 20 && this.hunger > 14 && this.thirst > 10) this.hp = Math.min(20, this.hp + 1);
      if (cold) {
        this.coldT++;
        if (this.coldT >= 2) {
          this.coldT = 0;
          this.hurtPlayer(1, this.p.x, this.p.z);
          this.toast("Bạn đang bị đóng băng! Hãy mặc giáp hoặc tìm chỗ ấm.");
        }
      } else this.coldT = 0;
      // lava / fire
      const feet = this.world.getBlock(Math.floor(this.p.x), Math.floor(this.p.y + 0.2), Math.floor(this.p.z));
      if (feet === B.LAVA) this.hurtPlayer(6, this.p.x, this.p.z);
    }
    const feet2 = this.world.getBlock(Math.floor(this.p.x), Math.floor(this.p.y + 0.2), Math.floor(this.p.z));
    if (feet2 === B.LAVA && this.frame % 15 === 0) this.hurtPlayer(3, this.p.x, this.p.z);
    if (feet2 === B.CACTUS && this.frame % 30 === 0) this.hurtPlayer(1, this.p.x, this.p.z);
  }

  // ------------------------------------------------------------ network
  private netTick(dt: number) {
    if (!this.net || this.netBusy) return;
    this.netTimer -= dt;
    if (this.netTimer > 0) return;
    this.netTimer = 0.11;
    const net = this.net;
    this.netBusy = true;
    const ev = this.outEv.splice(0, 300);
    const held = this.inv.held();
    const body: Record<string, unknown> = {
      a: "sync",
      room: net.room,
      pid: net.pid,
      seq: this.netSeq,
      me: { x: this.p.x, y: this.p.y, z: this.p.z, yaw: this.yaw, pitch: this.pitch, hp: this.hp, held: held ? held.id : 0 },
      ev,
    };
    if (this.auth) {
      const snap: unknown[][] = [];
      this.mobs.forEach((m) => {
        if (m.dead) return;
        snap.push([m.id, m.kind, +m.body.x.toFixed(2), +m.body.y.toFixed(2), +m.body.z.toFixed(2), +m.yaw.toFixed(2), Math.round(m.hp), m.maxHp, m.variant, m.state, m.lair ?? ""]);
      });
      body.mobs = snap;
    }
    netSync(body)
      .then((res) => {
        this.netBusy = false;
        this.netErr = 0;
        this.handleSync(res);
      })
      .catch((err: Error) => {
        this.netBusy = false;
        this.netErr++;
        this.outEv.unshift(...ev);
        if (this.netErr === 5) this.toast("Mất kết nối máy chủ: " + err.message);
      });
  }

  private handleSync(res: Record<string, unknown>) {
    const net = this.net!;
    const seq = res.seq as number;
    const evs = (res.ev as Record<string, unknown>[]) ?? [];
    this.applyLog(evs, net.pid);
    this.netSeq = seq;
    const wasAuth = this.auth;
    this.auth = !!res.host;
    if (this.auth && !wasAuth) {
      this.toast("Bạn là chủ phòng mới.");
      this.mobs.forEach((m) => this.removeMob(m));
    }
    if (!this.auth && wasAuth) this.mobs.forEach((m) => this.removeMob(m));
    const age = (res.age as number) / 1000;
    const cur = this.ageBase + (performance.now() - this.ageStamp) / 1000;
    if (Math.abs(age - cur) > 1.5) {
      this.ageBase = age;
      this.ageStamp = performance.now();
    }
    // players
    const list = (res.players as Record<string, unknown>[]) ?? [];
    this.playerCount = list.length + 1;
    const seen = new Set<string>();
    for (const pl of list) {
      const id = pl.id as string;
      seen.add(id);
      let r = this.remote.get(id);
      if (!r) {
        let hv = 0;
        for (let i = 0; i < id.length; i++) hv = (hv * 31 + id.charCodeAt(i)) % 360;
        const model = createModel("player", hv);
        const tag = makeNameTag(pl.name as string);
        this.scene.add(model.root);
        this.scene.add(tag);
        r = { id, name: pl.name as string, model, tag, x: pl.x as number, y: pl.y as number, z: pl.z as number, tx: 0, ty: 0, tz: 0, yaw: 0, tyaw: 0, hp: 20, speed: 0 };
        this.remote.set(id, r);
        this.toast(`${pl.name} đã tham gia thế giới.`);
      }
      r.tx = pl.x as number;
      r.ty = pl.y as number;
      r.tz = pl.z as number;
      r.tyaw = pl.yaw as number;
      r.hp = pl.hp as number;
      r.name = pl.name as string;
    }
    this.remote.forEach((r, id) => {
      if (!seen.has(id)) {
        this.scene.remove(r.model.root);
        this.scene.remove(r.tag);
        this.remote.delete(id);
        this.toast(`${r.name} đã rời đi.`);
      }
    });
    // inbox
    const inbox = (res.inbox as Record<string, unknown>[]) ?? [];
    for (const e of inbox) {
      if (e.t === "h") this.hurtPlayer(e.d as number, e.x as number, e.z as number);
      else if (e.t === "g") this.giveItems(e.items as [number, number][]);
    }
    // host queue
    const hq = (res.hq as Record<string, unknown>[]) ?? [];
    for (const e of hq) {
      if (e.t === "a") {
        const m = this.mobs.get(e.mob as number);
        if (m) this.damageMob(m, e.d as number, e.from as string, e.x as number, e.z as number);
      }
    }
    // mobs snapshot
    if (!this.auth && Array.isArray(res.mobs)) this.applySnapshot(res.mobs as unknown[][]);
  }

  private applySnapshot(list: unknown[][]) {
    const seen = new Set<number>();
    for (const s of list) {
      const id = s[0] as number;
      const kind = s[1] as MobKind;
      seen.add(id);
      let m = this.mobs.get(id);
      if (!m) {
        m = makeMob(id, kind, s[8] as number, s[2] as number, s[3] as number, s[4] as number, true);
        this.addMob(m);
      }
      m.remote = true;
      m.tx = s[2] as number;
      m.ty = s[3] as number;
      m.tz = s[4] as number;
      m.tyaw = s[5] as number;
      if (m.kind === "fb" || m.kind === "arrow") {
        m.body.x = m.tx;
        m.body.y = m.ty;
        m.body.z = m.tz;
      }
      if (m.kind === "arrow") {
        m.yaw = m.tyaw;
      }
      if (Math.round(m.hp) > (s[6] as number)) m.atk = Math.max(m.atk, 0);
      m.hp = s[6] as number;
      m.maxHp = s[7] as number;
      const st = s[9] as string;
      if (st !== m.state && (st === "ground" || m.state === "ground")) m.anim = st === "ground" ? 2 : 1;
      if (m.kind === "dragon") {
        m.anim = st === "ground" ? 2 : st === "circle" ? 0 : 1;
        m.lair = (s[10] as string) || undefined;
        if (st === "circle" && m.state !== "circle") m.atk = 0;
        if (m.state === "circle" && st === "circle") {
          /* keep */
        }
      }
      m.state = st;
    }
    this.mobs.forEach((m) => {
      if (!seen.has(m.id)) this.removeMob(m);
    });
  }

  // ------------------------------------------------------------ save
  save() {
    if (this.net || this.dead) return;
    try {
      const data: SaveData = {
        seed: this.world.seed,
        edits: this.world.allEdits(),
        inv: this.inv.toJSON(),
        x: this.p.x,
        y: this.p.y,
        z: this.p.z,
        hp: this.hp,
        hunger: this.hunger,
        thirst: this.thirst,
        age: this.ageBase + (performance.now() - this.ageStamp) / 1000,
        killed: Array.from(this.killed),
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {
      /* quota */
    }
  }

  // ------------------------------------------------------------ render
  private render(dt: number) {
    const cam = this.camera;
    const p = this.p;
    const bobY = Math.sin(this.bob * 2) * 0.04;
    cam.position.set(p.x, p.y + 1.62 + bobY, p.z);
    cam.rotation.set(this.pitch, this.yaw, 0);
    const headBlock = this.world.getBlock(Math.floor(p.x), Math.floor(p.y + 1.62), Math.floor(p.z));
    const under = headBlock === B.WATER;
    this.env.underwater = under;
    this.env.update(this.timeOfDay, dt, this.tmpV.set(p.x, p.y, p.z));

    // hand
    const held = this.inv.held();
    const hid = held ? held.id : -1;
    if (hid !== this.handId) {
      this.handId = hid;
      if (held) {
        const tile = itemDef(held.id).tile;
        const col = tile % ATLAS_COLS;
        const row = Math.floor(tile / ATLAS_COLS);
        this.handTex.offset.set(col / ATLAS_COLS, 1 - (row + 1) / ATLAS_COLS);
        this.hand.visible = true;
      } else this.hand.visible = false;
    }
    if (this.hand.visible) {
      const k = Math.sin(this.swing * Math.PI);
      this.hand.position.set(0.5 - k * 0.15, -0.42 + bobY * 1.5 - k * 0.1, -0.85 + k * 0.1);
      this.hand.rotation.set(-k * 1.1, -0.45, 0.35 - k * 0.5);
      const dl = 0.35 + 0.65 * this.env.daylight;
      (this.hand.material as THREE.MeshBasicMaterial).color.setRGB(dl, dl, dl);
    }

    if (this.post) {
      const f = this.post.final.uniforms;
      // sun screen position
      const sd = this.env.sunDir;
      const sp = this.tmpV.set(cam.position.x + sd.x * 500, cam.position.y + sd.y * 500, cam.position.z + sd.z * 500).project(cam);
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
      const facing = fwd.dot(sd);
      f.uSun.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5);
      const rays = this.quality === "high" && !under && this.env.elevation > -0.05 ? Math.max(0, facing) * Math.min(1, (this.env.elevation + 0.05) * 5) : 0;
      f.uRays.value = this.touch ? 0 : rays;
      f.uUnder.value = under ? 1 : 0;
      f.uDamage.value = this.damageFlash * 0.7 + (this.dead ? 0.7 : 0);
      f.uTime.value = performance.now() / 1000;
      this.post.render();
    } else {
      this.renderer.render(this.scene, cam);
    }
  }

  // ------------------------------------------------------------ hud
  getHud(): Hud {
    const p = this.p;
    const t = this.timeOfDay;
    const hour = (t * 24 + 6) % 24;
    const hh = Math.floor(hour);
    const mm = Math.floor((hour - hh) * 60);
    let boss: Hud["boss"] = null;
    let bd = 160;
    this.mobs.forEach((m) => {
      if (m.kind !== "dragon" || m.dead) return;
      const d = Math.hypot(m.body.x - p.x, m.body.z - p.z);
      if (d < bd) {
        bd = d;
        boss = { name: DRAGON_NAMES[m.variant % 3], hp: Math.max(0, m.hp), max: m.maxHp };
      }
    });
    const biome = this.world.terrain.biome(Math.floor(p.x), Math.floor(p.z));
    let target: string | null = null;
    if (this.targetMob) target = MOB_INFO[this.targetMob.kind].name;
    else if (this.targetBlock) target = BLOCKS[this.targetBlock.b].name;
    const players: { name: string; hp: number }[] = [];
    this.remote.forEach((r) => players.push({ name: r.name, hp: r.hp }));
    let nearest: Hud["nearest"] = null;
    if (this.nearest) {
      let rel = this.nearest.bearing + this.yaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      nearest = { name: this.nearest.name, dist: Math.round(this.nearest.dist), rel };
    }
    return {
      hp: this.hp,
      hunger: this.hunger,
      thirst: this.thirst,
      armor: this.inv.armor(),
      inv: this.inv.slots.map((s) => (s ? { ...s } : null)),
      sel: this.inv.sel,
      x: Math.floor(p.x),
      y: Math.floor(p.y),
      z: Math.floor(p.z),
      biome: BIOME_NAMES[biome] ?? biome,
      temp: this.tempLabel,
      clock: `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`,
      day: this.dayNumber,
      night: this.env.elevation < 0,
      players,
      room: this.net ? this.net.room : null,
      host: this.auth,
      boss,
      nearest,
      toasts: this.toasts.map((x) => ({ id: x.id, msg: x.msg })),
      chat: this.chat.slice(),
      dead: this.dead,
      fps: this.fps,
      underwater: this.env.underwater,
      mining: this.mining.active ? this.mining.p : 0,
      target,
      quality: this.quality,
      loading: this.loading,
    };
  }

  setQuality(q: Quality) {
    this.applyQuality(q);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.save();
    if (this.net) {
      try {
        void fetch(MP_URL, { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ a: "leave", room: this.net.room, pid: this.net.pid }) });
      } catch {
        /* ignore */
      }
    }
    for (const [t, type, fn] of this.listeners) t.removeEventListener(type, fn);
    this.releasePointer();
    this.post?.dispose();
    this.renderer.dispose();
    this.world.chunks.forEach((c) => {
      c.solid?.geometry.dispose();
      c.water?.geometry.dispose();
    });
  }
}

export { ITEMS };
