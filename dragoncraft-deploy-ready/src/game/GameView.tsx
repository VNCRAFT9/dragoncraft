"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Quality } from "./env";
import { ATLAS_COLS, buildAtlas } from "./blocks";
import { Engine, Hud, SaveData } from "./engine";
import { ITEMS, RECIPES, itemDef } from "./items";
import type { NetSession } from "./net";

export interface GameConfig {
  seed: number;
  name: string;
  quality: Quality;
  net: NetSession | null;
  save: SaveData | null;
}

let atlasUrl = "";
function getAtlasUrl() {
  if (!atlasUrl) atlasUrl = buildAtlas().toDataURL();
  return atlasUrl;
}

function Icon({ id, size = 40 }: { id: number; size?: number }) {
  const def = itemDef(id);
  const col = def.tile % ATLAS_COLS;
  const row = Math.floor(def.tile / ATLAS_COLS);
  return (
    <div
      style={{
        width: size,
        height: size,
        backgroundImage: `url(${getAtlasUrl()})`,
        backgroundSize: `${ATLAS_COLS * size}px ${ATLAS_COLS * size}px`,
        backgroundPosition: `-${col * size}px -${row * size}px`,
        imageRendering: "pixelated",
      }}
    />
  );
}

function Bar({ value, max, color, icon, label }: { value: number; max: number; color: string; icon: string; label?: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="flex items-center gap-1">
      <span className="w-5 text-center text-sm leading-none drop-shadow">{icon}</span>
      <div className="relative h-3.5 w-28 overflow-hidden rounded-sm border border-black/60 bg-black/50 sm:w-36">
        <div className="h-full transition-[width] duration-150" style={{ width: pct + "%", background: color }} />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[9px] font-bold text-white drop-shadow">
          {label ?? Math.ceil(value)}
        </div>
      </div>
    </div>
  );
}

function TouchBtn({ children, onDown, onUp, className = "", style }: { children: React.ReactNode; onDown?: () => void; onUp?: () => void; className?: string; style?: React.CSSProperties }) {
  return (
    <div
      className={"select-none rounded-full border-2 border-white/40 bg-black/35 text-white backdrop-blur-sm active:bg-white/30 flex items-center justify-center " + className}
      style={{ touchAction: "none", ...style }}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        onDown?.();
      }}
      onPointerUp={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onUp?.();
      }}
      onPointerCancel={() => onUp?.()}
    >
      {children}
    </div>
  );
}

export default function GameView({ config, onExit }: { config: GameConfig; onExit: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const touch = useMemo(() => typeof window !== "undefined" && ("ontouchstart" in window || navigator.maxTouchPoints > 0), []);
  const [menuOpen, setMenuOpen] = useState(!touch);
  const [invOpen, setInvOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatText, setChatText] = useState("");
  const [selSlot, setSelSlot] = useState<number | null>(null);
  const [portrait, setPortrait] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const stick = useRef<{ id: number; ox: number; oy: number } | null>(null);
  const [stickPos, setStickPos] = useState<{ ox: number; oy: number; x: number; y: number } | null>(null);
  const lookRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const flags = useRef({ menu: !touch, inv: false, chat: false });
  const everReady = useRef(false);

  // create engine
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let engine: Engine;
    try {
      engine = new Engine({
        canvas,
        seed: config.seed,
        name: config.name,
        quality: config.quality,
        touch,
        net: config.net,
        save: config.save,
        onHud: (h) => setHud(h),
      });
    } catch (e) {
      setErr("Không thể khởi tạo WebGL: " + (e as Error).message);
      return;
    }
    engineRef.current = engine;
    (window as unknown as { __engine?: Engine }).__engine = engine;
    engine.paused = flags.current.menu || flags.current.inv || flags.current.chat;
    const onLock = () => {
      setTimeout(() => {
        if (document.pointerLockElement) {
          flags.current.menu = false;
          setMenuOpen(false);
        } else if (!touch && !flags.current.inv && !flags.current.chat) {
          flags.current.menu = true;
          setMenuOpen(true);
        }
      }, 80);
    };
    document.addEventListener("pointerlockchange", onLock);
    const onSave = () => engine.save();
    window.addEventListener("beforeunload", onSave);
    const onVis = () => {
      if (document.hidden) engine.save();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("pointerlockchange", onLock);
      window.removeEventListener("beforeunload", onSave);
      document.removeEventListener("visibilitychange", onVis);
      engine.dispose();
      engineRef.current = null;
    };
  }, [config, touch]);

  // sync paused flag
  useEffect(() => {
    flags.current = { menu: menuOpen, inv: invOpen, chat: chatOpen };
    const e = engineRef.current;
    if (e) {
      e.paused = menuOpen || invOpen || chatOpen;
      if (e.paused) {
        e.input.breakHeld = false;
        e.input.useHeld = false;
        e.input.jump = false;
        e.setStick(0, 0);
      }
    }
  }, [menuOpen, invOpen, chatOpen]);

  // orientation
  useEffect(() => {
    const f = () => setPortrait(window.innerHeight > window.innerWidth * 1.05);
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);

  // keyboard shortcuts
  useEffect(() => {
    const kd = (ev: KeyboardEvent) => {
      if (chatOpen) {
        if (ev.key === "Escape") {
          setChatOpen(false);
        }
        return;
      }
      if (ev.code === "KeyE") {
        ev.preventDefault();
        if (invOpen) {
          setInvOpen(false);
          if (!touch) engineRef.current?.canvas.requestPointerLock?.();
        } else if (!menuOpen) {
          setInvOpen(true);
          engineRef.current?.releasePointer();
        }
      } else if (ev.code === "KeyT" || ev.code === "Enter") {
        if (!menuOpen && !invOpen && config.net) {
          ev.preventDefault();
          setChatOpen(true);
          engineRef.current?.releasePointer();
        }
      } else if (ev.code === "Escape") {
        if (invOpen) setInvOpen(false);
      }
    };
    window.addEventListener("keydown", kd);
    return () => window.removeEventListener("keydown", kd);
  }, [chatOpen, invOpen, menuOpen, touch, config.net]);

  const eng = () => engineRef.current;

  const resume = useCallback(() => {
    setMenuOpen(false);
    setInvOpen(false);
    if (!touch) setTimeout(() => engineRef.current?.canvas.requestPointerLock?.(), 0);
  }, [touch]);

  const goFullscreen = () => {
    const el = document.documentElement;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => undefined);
      const so = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
      so?.lock?.("landscape").catch(() => undefined);
    } else {
      document.exitFullscreen?.().catch(() => undefined);
    }
  };

  const exit = () => {
    engineRef.current?.save();
    onExit();
  };

  const canCraft = (i: number) => {
    if (!hud) return false;
    return RECIPES[i].inp.every(([id, n]) => countOf(hud, id) >= n);
  };

  if (err) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center gap-4 bg-slate-950 p-6 text-center text-white">
        <p>{err}</p>
        <button className="rounded bg-amber-500 px-4 py-2 font-bold text-black" onClick={onExit}>
          Quay lại
        </button>
      </div>
    );
  }

  const slotSize = touch ? 38 : 44;
  if (hud && hud.loading >= 0.99) everReady.current = true;
  const ready = everReady.current;

  return (
    <div className="fixed inset-0 select-none overflow-hidden bg-black" style={{ touchAction: "none" }}>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" style={{ touchAction: "none" }} />

      {/* look zone (touch) */}
      {touch && !menuOpen && !invOpen && (
        <div
          className="absolute inset-0 z-[1]"
          style={{ touchAction: "none" }}
          onPointerDown={(e) => {
            if (e.clientX < window.innerWidth * 0.38) return;
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            lookRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
          }}
          onPointerMove={(e) => {
            const l = lookRef.current;
            if (!l || l.id !== e.pointerId) return;
            eng()?.look(e.clientX - l.x, e.clientY - l.y, 0.0048);
            l.x = e.clientX;
            l.y = e.clientY;
          }}
          onPointerUp={(e) => {
            if (lookRef.current?.id === e.pointerId) lookRef.current = null;
          }}
          onPointerCancel={() => (lookRef.current = null)}
        />
      )}

      {/* joystick zone */}
      {touch && !menuOpen && !invOpen && (
        <div
          className="absolute bottom-0 left-0 z-[2] h-[75%] w-[38%]"
          style={{ touchAction: "none" }}
          onPointerDown={(e) => {
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            stick.current = { id: e.pointerId, ox: e.clientX, oy: e.clientY };
            setStickPos({ ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
          }}
          onPointerMove={(e) => {
            const s = stick.current;
            if (!s || s.id !== e.pointerId) return;
            let dx = e.clientX - s.ox;
            let dy = e.clientY - s.oy;
            const r = 55;
            const l = Math.hypot(dx, dy);
            if (l > r) {
              dx = (dx / l) * r;
              dy = (dy / l) * r;
            }
            eng()?.setStick(dx / r, -dy / r);
            const en = eng();
            if (en) en.sprintToggle = Math.hypot(dx, dy) / r > 0.93 && -dy / r > 0.6;
            setStickPos({ ox: s.ox, oy: s.oy, x: dx, y: dy });
          }}
          onPointerUp={(e) => {
            if (stick.current?.id === e.pointerId) {
              stick.current = null;
              eng()?.setStick(0, 0);
              const en = eng();
              if (en) en.sprintToggle = false;
              setStickPos(null);
            }
          }}
          onPointerCancel={() => {
            stick.current = null;
            eng()?.setStick(0, 0);
            setStickPos(null);
          }}
        >
          {!stickPos && <div className="absolute h-28 w-28 rounded-full border-2 border-white/25 bg-white/5" style={{ bottom: "calc(2.5rem + env(safe-area-inset-bottom))", left: "calc(2.5rem + env(safe-area-inset-left))" }} />}
        </div>
      )}
      {touch && stickPos && (
        <div className="pointer-events-none absolute z-[3]" style={{ left: stickPos.ox - 55, top: stickPos.oy - 55 }}>
          <div className="h-[110px] w-[110px] rounded-full border-2 border-white/40 bg-white/10" />
          <div className="absolute h-12 w-12 rounded-full border-2 border-white/70 bg-white/40" style={{ left: 55 - 24 + stickPos.x, top: 55 - 24 + stickPos.y }} />
        </div>
      )}

      {/* crosshair */}
      {hud && !hud.dead && !menuOpen && !invOpen && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 z-[3] -translate-x-1/2 -translate-y-1/2">
          <div className="absolute left-[-9px] top-[-1px] h-[2px] w-[18px] bg-white/80 mix-blend-difference" />
          <div className="absolute left-[-1px] top-[-9px] h-[18px] w-[2px] bg-white/80 mix-blend-difference" />
          {hud.target && <div className="absolute left-1/2 top-4 -translate-x-1/2 whitespace-nowrap rounded bg-black/40 px-2 py-0.5 text-[11px] text-white">{hud.target}</div>}
          {hud.mining > 0 && (
            <div className="absolute left-1/2 top-9 h-1.5 w-20 -translate-x-1/2 overflow-hidden rounded bg-black/50">
              <div className="h-full bg-amber-400" style={{ width: hud.mining * 100 + "%" }} />
            </div>
          )}
        </div>
      )}

      {/* damage vignette for underwater */}
      {hud?.underwater && <div className="pointer-events-none absolute inset-0 z-[2] bg-cyan-900/20" />}

      {/* top-left info */}
      {hud && (
        <div
          className="pointer-events-none absolute z-[4] max-w-[46%] text-[11px] leading-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] sm:text-xs"
          style={{ left: "calc(0.5rem + env(safe-area-inset-left))", top: "calc(0.5rem + env(safe-area-inset-top))" }}
        >
          <div className="font-bold">
            Ngày {hud.day} · {hud.clock} {hud.night ? "🌙" : "☀️"}
          </div>
          <div>
            {hud.biome} · {hud.temp}
          </div>
          <div className="opacity-80">
            XYZ {hud.x} {hud.y} {hud.z} · {hud.fps} FPS
          </div>
          {hud.nearest && (
            <div className="mt-1 flex items-center gap-1 rounded bg-black/35 px-1.5 py-0.5">
              <span style={{ display: "inline-block", transform: `rotate(${hud.nearest.rel}rad)` }} className="text-amber-300">
                ➤
              </span>
              <span>
                {hud.nearest.name} · {hud.nearest.dist}m
              </span>
            </div>
          )}
          {hud.chat.length > 0 && (
            <div className="mt-1 space-y-0.5 rounded bg-black/30 p-1">
              {hud.chat.map((c, i) => (
                <div key={i}>{c}</div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* top-right: players + buttons */}
      <div className="absolute z-[6] flex flex-col items-end gap-1" style={{ right: "calc(0.5rem + env(safe-area-inset-right))", top: "calc(0.5rem + env(safe-area-inset-top))" }}>
        <div className="flex gap-1.5">
          {config.net && (
            <button
              className="rounded border border-white/30 bg-black/45 px-2 py-1 text-xs text-white"
              onClick={() => {
                setChatOpen(true);
                eng()?.releasePointer();
              }}
            >
              💬
            </button>
          )}
          <button
            className="rounded border border-white/30 bg-black/45 px-2 py-1 text-xs text-white"
            onClick={() => {
              setInvOpen(true);
              eng()?.releasePointer();
            }}
          >
            🎒 {touch ? "" : "(E)"}
          </button>
          <button
            className="rounded border border-white/30 bg-black/45 px-2 py-1 text-xs text-white"
            onClick={() => {
              setMenuOpen(true);
              eng()?.releasePointer();
            }}
          >
            ⏸
          </button>
        </div>
        {hud?.room && (
          <div className="rounded bg-black/45 px-2 py-1 text-right text-[11px] text-white">
            Phòng <b className="tracking-widest text-amber-300">{hud.room}</b>
            <div className="opacity-80">{hud.host ? "Chủ phòng" : "Thành viên"} · {hud.players.length + 1} người</div>
            {hud.players.map((p, i) => (
              <div key={i}>
                {p.name} ❤{Math.ceil(p.hp)}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* boss bar */}
      {hud?.boss && (
        <div className="pointer-events-none absolute left-1/2 z-[4] w-[44%] max-w-md -translate-x-1/2 text-center" style={{ top: "calc(0.5rem + env(safe-area-inset-top))" }}>
          <div className="text-xs font-bold text-white drop-shadow">🐉 {hud.boss.name}</div>
          <div className="h-3 overflow-hidden rounded border border-black bg-black/60">
            <div className="h-full bg-gradient-to-r from-purple-700 to-red-500" style={{ width: (hud.boss.hp / hud.boss.max) * 100 + "%" }} />
          </div>
        </div>
      )}

      {/* toasts */}
      {hud && (
        <div className="pointer-events-none absolute left-1/2 top-[18%] z-[4] flex -translate-x-1/2 flex-col items-center gap-1">
          {hud.toasts.map((t) => (
            <div key={t.id} className="rounded bg-black/55 px-3 py-1 text-center text-xs text-white shadow sm:text-sm">
              {t.msg}
            </div>
          ))}
        </div>
      )}

      {/* bottom: stats + hotbar */}
      {hud && (
        <div className="pointer-events-none absolute left-1/2 z-[5] flex -translate-x-1/2 flex-col items-center gap-1" style={{ bottom: "calc(0.25rem + env(safe-area-inset-bottom))" }}>
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5">
            <Bar value={hud.hp} max={20} color="linear-gradient(#ff5a5a,#c01818)" icon="❤️" />
            <Bar value={hud.hunger} max={20} color="linear-gradient(#f0a040,#a05010)" icon="🍖" />
            <Bar value={hud.thirst} max={20} color="linear-gradient(#5ab4ff,#1860c0)" icon="💧" />
            {hud.armor > 0 && <Bar value={hud.armor * 100} max={100} color="linear-gradient(#c8c8d8,#6a6a80)" icon="🛡️" label={Math.round(hud.armor * 100) + "%"} />}
          </div>
          <div className="pointer-events-auto flex gap-0.5 rounded bg-black/50 p-0.5">
            {hud.inv.slice(0, 9).map((s, i) => (
              <div
                key={i}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  eng()?.selectSlot(i);
                }}
                className={"relative flex items-center justify-center border-2 " + (i === hud.sel ? "border-amber-300 bg-white/25" : "border-white/20 bg-black/30")}
                style={{ width: slotSize + 6, height: slotSize + 6 }}
              >
                {s && <Icon id={s.id} size={slotSize - 4} />}
                {s && s.n > 1 && <span className="absolute bottom-0 right-0.5 text-[10px] font-bold text-white drop-shadow-[0_1px_1px_#000]">{s.n}</span>}
                {!touch && <span className="absolute left-0.5 top-0 text-[8px] text-white/60">{i + 1}</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* touch action buttons */}
      {touch && !menuOpen && !invOpen && !chatOpen && hud && !hud.dead && (
        <>
          <div className="absolute z-[6]" style={{ bottom: "calc(1.5rem + env(safe-area-inset-bottom))", right: "calc(1.25rem + env(safe-area-inset-right))" }}>
            <TouchBtn
              className="h-24 w-24 text-3xl"
              onDown={() => {
                const e = eng();
                if (e) e.input.breakHeld = true;
              }}
              onUp={() => {
                const e = eng();
                if (e) e.input.breakHeld = false;
              }}
            >
              ⚔️
            </TouchBtn>
          </div>
          <div className="absolute z-[6]" style={{ bottom: "calc(110px + env(safe-area-inset-bottom))", right: "calc(118px + env(safe-area-inset-right))" }}>
            <TouchBtn
              className="h-16 w-16 text-2xl"
              onDown={() => {
                const e = eng();
                if (e) {
                  e.input.usePressed = true;
                  e.input.useHeld = true;
                }
              }}
              onUp={() => {
                const e = eng();
                if (e) e.input.useHeld = false;
              }}
            >
              ✋
            </TouchBtn>
          </div>
          <div className="absolute z-[6]" style={{ bottom: "calc(130px + env(safe-area-inset-bottom))", right: "calc(1.5rem + env(safe-area-inset-right))" }}>
            <TouchBtn
              className="h-16 w-16 text-2xl"
              onDown={() => {
                const e = eng();
                if (e) e.input.jump = true;
              }}
              onUp={() => {
                const e = eng();
                if (e) e.input.jump = false;
              }}
            >
              ⬆️
            </TouchBtn>
          </div>
          <div className="absolute z-[6]" style={{ bottom: "calc(1.5rem + env(safe-area-inset-bottom))", right: "calc(130px + env(safe-area-inset-right))" }}>
            <TouchBtn
              className="h-12 w-12 text-lg"
              onDown={() => {
                const e = eng();
                if (e) e.sprintToggle = !e.sprintToggle;
              }}
            >
              🏃
            </TouchBtn>
          </div>
        </>
      )}

      {/* chat input */}
      {chatOpen && (
        <form
          className="absolute bottom-16 left-1/2 z-[20] flex w-[70%] max-w-lg -translate-x-1/2 gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            eng()?.sendChat(chatText);
            setChatText("");
            setChatOpen(false);
            if (!touch) setTimeout(() => eng()?.canvas.requestPointerLock?.(), 0);
          }}
        >
          <input autoFocus value={chatText} onChange={(e) => setChatText(e.target.value)} placeholder="Nhắn tin cho bạn bè..." className="flex-1 rounded border border-white/40 bg-black/70 px-3 py-2 text-white outline-none" />
          <button className="rounded bg-amber-500 px-3 font-bold text-black">Gửi</button>
        </form>
      )}

      {/* inventory */}
      {invOpen && hud && (
        <div className="absolute inset-0 z-[30] flex items-center justify-center bg-black/60 p-2">
          <div className="flex max-h-full w-full max-w-4xl flex-col gap-2 overflow-hidden rounded-lg border border-amber-200/30 bg-slate-900/95 p-3 text-white shadow-2xl sm:flex-row">
            <div className="shrink-0">
              <div className="mb-1 flex items-center justify-between">
                <h3 className="font-bold text-amber-300">🎒 Hành trang</h3>
                <button className="rounded bg-white/10 px-2 py-0.5 text-xs" onClick={() => { setInvOpen(false); setSelSlot(null); if (!touch) setTimeout(() => eng()?.canvas.requestPointerLock?.(), 0); }}>
                  Đóng ✕
                </button>
              </div>
              <div className="grid grid-cols-9 gap-0.5">
                {[...hud.inv.slice(9), ...hud.inv.slice(0, 9)].map((s, k) => {
                  const i = k < 27 ? k + 9 : k - 27;
                  return (
                    <div
                      key={k}
                      onClick={() => {
                        if (selSlot === null) {
                          if (s) setSelSlot(i);
                          else eng()?.selectSlot(i < 9 ? i : eng()!.inv.sel);
                        } else {
                          if (selSlot !== i) eng()?.swapSlots(selSlot, i);
                          setSelSlot(null);
                        }
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        eng()?.dropSlot(i);
                      }}
                      className={"relative flex cursor-pointer items-center justify-center border " + (selSlot === i ? "border-amber-300 bg-amber-300/30" : k >= 27 ? "border-white/30 bg-white/10" : "border-white/15 bg-black/30") + (k === 27 ? " mt-0" : "")}
                      style={{ width: 40, height: 40, marginTop: k >= 27 && k < 36 ? 6 : 0 }}
                      title={s ? itemDef(s.id).name : ""}
                    >
                      {s && <Icon id={s.id} size={34} />}
                      {s && s.n > 1 && <span className="absolute bottom-0 right-0.5 text-[10px] font-bold drop-shadow-[0_1px_1px_#000]">{s.n}</span>}
                    </div>
                  );
                })}
              </div>
              <p className="mt-1 text-[10px] text-white/60">Chạm 2 ô để đổi chỗ · Nhấp chuột phải để vứt · Hàng dưới là thanh nhanh</p>
              {selSlot !== null && hud.inv[selSlot] && (
                <div className="mt-1 rounded bg-black/40 p-1.5 text-xs">
                  <b>{itemDef(hud.inv[selSlot]!.id).name}</b> {itemDef(hud.inv[selSlot]!.id).desc ?? ""}
                </div>
              )}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto pr-1" style={{ maxHeight: "70vh" }}>
              <h3 className="mb-1 font-bold text-amber-300">🔨 Chế tạo</h3>
              <div className="grid grid-cols-1 gap-1 md:grid-cols-2">
                {RECIPES.map((r, i) => {
                  const ok = canCraft(i);
                  return (
                    <div key={i} className={"flex items-center gap-2 rounded border p-1.5 " + (ok ? "border-emerald-400/60 bg-emerald-900/20" : "border-white/10 bg-black/30 opacity-70")}>
                      <Icon id={r.out} size={34} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-bold">
                          {itemDef(r.out).name} ×{r.n}
                        </div>
                        <div className="flex flex-wrap gap-x-2 text-[10px]">
                          {r.inp.map(([id, n]) => {
                            const have = countOf(hud, id);
                            return (
                              <span key={id} className={have >= n ? "text-emerald-300" : "text-red-300"}>
                                {itemDef(id).name} {have}/{n}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                      <button disabled={!ok} onClick={() => eng()?.craft(i)} className="rounded bg-amber-500 px-2 py-1 text-xs font-bold text-black disabled:bg-gray-600 disabled:text-gray-300">
                        Chế
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* pause / start menu */}
      {menuOpen && !invOpen && (
        <div className="absolute inset-0 z-[40] flex items-center justify-center bg-black/65 p-3">
          <div className="max-h-full w-full max-w-md overflow-y-auto rounded-xl border border-amber-200/30 bg-slate-900/95 p-5 text-white shadow-2xl">
            <h2 className="mb-1 text-center text-2xl font-black tracking-wide text-amber-300">DRAGONCRAFT</h2>
            <p className="mb-3 text-center text-xs text-white/60">{touch ? "Chạm để tiếp tục" : "Nhấp 'Tiếp tục' để khóa chuột và chơi"}</p>
            {hud?.room && (
              <div className="mb-3 rounded border border-amber-300/40 bg-amber-300/10 p-2 text-center">
                <div className="text-xs text-white/70">Mã phòng - gửi cho bạn bè</div>
                <div className="text-3xl font-black tracking-[0.3em] text-amber-300">{hud.room}</div>
                <button className="mt-1 rounded bg-white/15 px-2 py-0.5 text-xs" onClick={() => navigator.clipboard?.writeText(hud.room ?? "")}>
                  Sao chép mã
                </button>
              </div>
            )}
            <button className="mb-2 w-full rounded-lg bg-emerald-500 py-3 text-lg font-bold text-black active:scale-95" onClick={resume}>
              ▶ Tiếp tục
            </button>
            <div className="mb-2 grid grid-cols-3 gap-1.5">
              {(["low", "med", "high"] as Quality[]).map((q) => (
                <button
                  key={q}
                  onClick={() => eng()?.setQuality(q)}
                  className={"rounded border py-1.5 text-xs font-bold " + (hud?.quality === q ? "border-amber-300 bg-amber-300/25 text-amber-200" : "border-white/20 bg-white/5")}
                >
                  {q === "low" ? "Đồ họa thấp" : q === "med" ? "Trung bình" : "Cao (BSL)"}
                </button>
              ))}
            </div>
            <button className="mb-2 w-full rounded-lg border border-white/20 bg-white/10 py-2 text-sm" onClick={goFullscreen}>
              ⛶ Toàn màn hình / Xoay ngang
            </button>
            <button className="w-full rounded-lg border border-red-400/50 bg-red-500/20 py-2 text-sm text-red-200" onClick={exit}>
              Lưu & thoát ra menu
            </button>
            <div className="mt-3 text-[11px] leading-relaxed text-white/60">
              {touch ? (
                <>Cần trái: di chuyển (đẩy hết cỡ để chạy) · Vuốt bên phải: nhìn · ⚔️ giữ để đào/đánh · ✋ đặt khối/ăn/uống/mở rương · ⬆️ nhảy</>
              ) : (
                <>WASD di chuyển · Shift chạy · Space nhảy · Chuột trái giữ: đào/đánh · Chuột phải: đặt/ăn/uống/mở rương/bắn cung · 1-9 chọn · E hành trang · T chat</>
              )}
            </div>
          </div>
        </div>
      )}

      {/* death */}
      {hud?.dead && (
        <div className="absolute inset-0 z-[50] flex flex-col items-center justify-center gap-4 bg-red-950/80 text-white">
          <h2 className="text-4xl font-black text-red-300 drop-shadow">Bạn đã chết!</h2>
          <p className="text-sm text-white/70">Thế giới RLCraft thật tàn khốc...</p>
          <button
            className="rounded-lg bg-amber-400 px-6 py-3 text-lg font-bold text-black active:scale-95"
            onClick={() => {
              eng()?.respawn();
              if (!touch) setTimeout(() => eng()?.canvas.requestPointerLock?.(), 0);
            }}
          >
            Hồi sinh
          </button>
        </div>
      )}

      {/* loading */}
      {!ready && (
        <div className="absolute inset-0 z-[60] flex flex-col items-center justify-center gap-3 bg-slate-950 text-white">
          <div className="text-3xl font-black tracking-widest text-amber-300">DRAGONCRAFT</div>
          <div className="text-sm text-white/70">Đang tạo thế giới ngẫu nhiên...</div>
          <div className="h-2 w-56 overflow-hidden rounded bg-white/10">
            <div className="h-full bg-amber-400 transition-all" style={{ width: (hud?.loading ?? 0) * 100 + "%" }} />
          </div>
        </div>
      )}

      {/* portrait hint */}
      {touch && portrait && (
        <div className="absolute inset-0 z-[70] flex flex-col items-center justify-center gap-3 bg-slate-950/95 text-center text-white">
          <div className="text-6xl" style={{ animation: "spin 2s ease-in-out infinite alternate" }}>📱</div>
          <div className="text-lg font-bold">Hãy xoay ngang điện thoại</div>
          <div className="text-xs text-white/60">Game được thiết kế cho màn hình ngang</div>
          <button className="rounded bg-amber-400 px-4 py-2 text-sm font-bold text-black" onClick={goFullscreen}>
            Toàn màn hình
          </button>
        </div>
      )}
      <style>{`@keyframes spin{from{transform:rotate(0)}to{transform:rotate(-90deg)}}`}</style>
    </div>
  );
}

function countOf(hud: Hud, id: number) {
  let c = 0;
  for (const s of hud.inv) if (s && s.id === id) c += s.n;
  return c;
}

export { ITEMS };
