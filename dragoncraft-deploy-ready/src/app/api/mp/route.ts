import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

interface Player {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  held: number;
  last: number;
  inbox: unknown[];
}

interface Room {
  code: string;
  seed: number;
  created: number;
  players: Map<string, Player>;
  log: Record<string, unknown>[];
  host: string;
  hostQ: unknown[];
  mobs: unknown[];
  last: number;
}

const g = globalThis as unknown as { __rooms?: Map<string, Room> };
const rooms = (g.__rooms ??= new Map<string, Room>());

const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function newCode(): string {
  for (let tries = 0; tries < 50; tries++) {
    let c = "";
    for (let i = 0; i < 5; i++) c += ALPHA[Math.floor(Math.random() * ALPHA.length)];
    if (!rooms.has(c)) return c;
  }
  return "R" + Date.now().toString(36).slice(-4).toUpperCase();
}

function pid(): string {
  return Math.random().toString(36).slice(2, 10);
}

function cleanup() {
  const now = Date.now();
  rooms.forEach((r, code) => {
    r.players.forEach((p, id) => {
      if (now - p.last > 12000) r.players.delete(id);
    });
    if (r.players.size === 0 && now - r.last > 10 * 60 * 1000) rooms.delete(code);
    else if (!r.players.has(r.host)) {
      const first = r.players.keys().next();
      if (!first.done) {
        r.host = first.value;
        r.hostQ = [];
        r.mobs = [];
      }
    }
  });
}

function num(v: unknown, d = 0): number {
  return typeof v === "number" && Number.isFinite(v) ? v : d;
}

function addPlayer(room: Room, name: string): Player {
  const p: Player = { id: pid(), name: String(name || "Người chơi").slice(0, 14), x: 0, y: 80, z: 0, yaw: 0, pitch: 0, hp: 20, held: 0, last: Date.now(), inbox: [] };
  room.players.set(p.id, p);
  return p;
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }
  cleanup();
  const a = body.a;
  if (a === "create") {
    const code = newCode();
    const room: Room = {
      code,
      seed: Math.floor(num(body.seed, Math.random() * 2e9)) | 0,
      created: Date.now(),
      players: new Map(),
      log: [],
      host: "",
      hostQ: [],
      mobs: [],
      last: Date.now(),
    };
    const p = addPlayer(room, String(body.name ?? ""));
    room.host = p.id;
    rooms.set(code, room);
    return NextResponse.json({ room: code, pid: p.id, seed: room.seed, age: 0, host: true, log: [] });
  }
  const code = String(body.room ?? "").toUpperCase().trim();
  const room = rooms.get(code);
  if (!room) return NextResponse.json({ error: "Không tìm thấy phòng " + code }, { status: 404 });
  room.last = Date.now();

  if (a === "join") {
    if (room.players.size >= 8) return NextResponse.json({ error: "Phòng đã đầy (8 người)" }, { status: 409 });
    const p = addPlayer(room, String(body.name ?? ""));
    return NextResponse.json({
      room: code,
      pid: p.id,
      seed: room.seed,
      age: Date.now() - room.created,
      host: room.host === p.id,
      log: room.log,
    });
  }

  const id = String(body.pid ?? "");
  const me = room.players.get(id);
  if (!me) return NextResponse.json({ error: "Bạn đã bị mất kết nối với phòng" }, { status: 410 });

  if (a === "leave") {
    room.players.delete(id);
    return NextResponse.json({ ok: true });
  }

  if (a === "sync") {
    me.last = Date.now();
    const st = (body.me ?? {}) as Record<string, unknown>;
    me.x = num(st.x);
    me.y = num(st.y);
    me.z = num(st.z);
    me.yaw = num(st.yaw);
    me.pitch = num(st.pitch);
    me.hp = num(st.hp, 20);
    me.held = num(st.held);
    const evs = Array.isArray(body.ev) ? (body.ev as Record<string, unknown>[]) : [];
    for (const e of evs.slice(0, 400)) {
      const t = e.t;
      if (t === "b" || t === "k") room.log.push({ ...e, p: id });
      else if (t === "c") room.log.push({ t: "c", m: String(e.m ?? "").slice(0, 120), n: me.name, p: id });
      else if (t === "a") room.hostQ.push({ ...e, from: id });
      else if (t === "h" || t === "g") {
        const target = room.players.get(String(e.to));
        if (target) target.inbox.push(e);
      }
    }
    if (room.host === id && Array.isArray(body.mobs)) room.mobs = body.mobs;
    const since = Math.max(0, Math.floor(num(body.seq)));
    const isHost = room.host === id;
    const out = {
      seq: room.log.length,
      ev: room.log.slice(since),
      players: Array.from(room.players.values())
        .filter((p) => p.id !== id)
        .map((p) => ({ id: p.id, name: p.name, x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, hp: p.hp, held: p.held })),
      host: isHost,
      hostId: room.host,
      age: Date.now() - room.created,
      inbox: me.inbox.splice(0),
      hq: isHost ? room.hostQ.splice(0) : [],
      mobs: isHost ? null : room.mobs,
    };
    return NextResponse.json(out);
  }
  return NextResponse.json({ error: "unknown action" }, { status: 400 });
}
