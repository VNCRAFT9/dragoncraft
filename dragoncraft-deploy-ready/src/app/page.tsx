"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { GameConfig } from "@/game/GameView";
import type { Quality } from "@/game/env";
import { SAVE_KEY, type SaveData } from "@/game/engine";
import { netCreate, netJoin } from "@/game/net";

const GameView = dynamic(() => import("@/game/GameView"), {
  ssr: false,
  loading: () => <div className="flex h-screen items-center justify-center bg-slate-950 text-white">Đang tải game...</div>,
});

function seedFromText(t: string): number {
  const s = t.trim();
  if (!s) return Math.floor(Math.random() * 2147483647);
  if (/^-?\d+$/.test(s)) return parseInt(s, 10) | 0;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h | 0;
}

const FEATURES = [
  { i: "🐉", t: "Rồng Lửa · Băng · Sét", d: "Hang rồng trên đỉnh núi, rồng phun lửa phá khối, đáp xuống chiến đấu." },
  { i: "🏰", t: "Tháp, Lâu đài, Làng", d: "Tháp cổ cao chót vót, lâu đài, tháp pháp sư, hầm mộ, tàn tích, trại hoang." },
  { i: "🌍", t: "Thế giới ngẫu nhiên", d: "Mỗi lần tạo là một thế giới mới: sa mạc, tuyết, rừng, núi, đại dương, hang động." },
  { i: "✨", t: "Đồ họa kiểu BSL", d: "Bóng đổ mềm, bloom, tia nắng, nước phản chiếu, bầu trời & mây, ngày đêm." },
  { i: "📱", t: "Chơi được trên điện thoại", d: "Màn hình ngang, cần điều khiển cảm ứng, tự giảm đồ họa nếu máy yếu." },
  { i: "👥", t: "Chơi cùng bạn bè", d: "Tạo phòng, chia sẻ mã 5 ký tự. Cùng săn rồng trong một thế giới." },
];

export default function Home() {
  const [config, setConfig] = useState<GameConfig | null>(null);
  const [name, setName] = useState("");
  const [seedText, setSeedText] = useState("");
  const [code, setCode] = useState("");
  const [quality, setQuality] = useState<Quality>("med");
  const [save, setSave] = useState<SaveData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [touch, setTouch] = useState(false);

  useEffect(() => {
    const isTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
    setTouch(isTouch);
    const q = localStorage.getItem("rl_quality") as Quality | null;
    setQuality(q ?? (isTouch ? "low" : "high"));
    setName(localStorage.getItem("rl_name") ?? "");
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) setSave(JSON.parse(raw) as SaveData);
    } catch {
      /* ignore */
    }
  }, []);

  const prep = () => {
    localStorage.setItem("rl_name", name);
    localStorage.setItem("rl_quality", quality);
    if (touch) {
      const el = document.documentElement;
      el.requestFullscreen?.().catch(() => undefined);
      const so = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
      so?.lock?.("landscape").catch(() => undefined);
    }
  };
  const pname = () => name.trim() || "Người chơi" + Math.floor(Math.random() * 99);

  const startSolo = () => {
    prep();
    localStorage.removeItem(SAVE_KEY);
    setConfig({ seed: seedFromText(seedText), name: pname(), quality, net: null, save: null });
  };
  const resumeSave = () => {
    if (!save) return;
    prep();
    setConfig({ seed: save.seed, name: pname(), quality, net: null, save });
  };
  const createRoom = async () => {
    prep();
    setBusy(true);
    setError("");
    try {
      const seed = seedFromText(seedText);
      const net = await netCreate(seed, pname());
      setConfig({ seed: net.seed, name: net.name, quality, net, save: null });
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };
  const joinRoom = async () => {
    if (code.trim().length < 3) {
      setError("Nhập mã phòng của bạn bè");
      return;
    }
    prep();
    setBusy(true);
    setError("");
    try {
      const net = await netJoin(code.trim().toUpperCase(), pname());
      setConfig({ seed: net.seed, name: net.name, quality, net, save: null });
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };

  if (config) {
    return (
      <GameView
        config={config}
        onExit={() => {
          setConfig(null);
          try {
            const raw = localStorage.getItem(SAVE_KEY);
            setSave(raw ? (JSON.parse(raw) as SaveData) : null);
          } catch {
            /* ignore */
          }
        }}
      />
    );
  }

  return (
    <main
      className="min-h-screen w-full overflow-y-auto bg-slate-950 text-white"
      style={{ backgroundImage: `linear-gradient(rgba(5,8,20,0.55),rgba(5,8,20,0.9)), url(${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/images/hero.jpg)`, backgroundSize: "cover", backgroundPosition: "center", backgroundAttachment: "fixed" }}
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-5 px-4 py-6 md:py-10">
        <header className="text-center">
          <div className="mb-1 text-xs font-bold uppercase tracking-[0.4em] text-amber-300/80">Voxel Survival · Dragons · Towers</div>
          <h1 className="bg-gradient-to-b from-amber-200 to-orange-500 bg-clip-text text-5xl font-black tracking-wider text-transparent drop-shadow-[0_4px_12px_rgba(255,120,0,0.45)] md:text-7xl">DRAGONCRAFT</h1>
          <p className="mx-auto mt-2 max-w-xl text-sm text-white/80 md:text-base">Sinh tồn khốc liệt kiểu RLCraft ngay trên trình duyệt. Săn rồng, chinh phục tòa tháp, lâu đài — một mình hoặc cùng bạn bè, cả trên điện thoại.</p>
        </header>

        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-white/15 bg-slate-900/80 p-4 backdrop-blur">
            <h2 className="mb-3 text-lg font-bold text-amber-300">⚔️ Chơi một mình</h2>
            <label className="mb-1 block text-xs text-white/60">Tên nhân vật</label>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={14} placeholder="Nhập tên của bạn" className="mb-3 w-full rounded-lg border border-white/20 bg-black/40 px-3 py-2 text-sm outline-none focus:border-amber-300" />
            <label className="mb-1 block text-xs text-white/60">Mã thế giới (để trống = ngẫu nhiên)</label>
            <input value={seedText} onChange={(e) => setSeedText(e.target.value)} placeholder="vd: rong-lua-123" className="mb-3 w-full rounded-lg border border-white/20 bg-black/40 px-3 py-2 text-sm outline-none focus:border-amber-300" />
            <label className="mb-1 block text-xs text-white/60">Chất lượng đồ họa</label>
            <div className="mb-3 grid grid-cols-3 gap-1.5">
              {(
                [
                  ["low", "Thấp", "Điện thoại yếu"],
                  ["med", "Trung bình", "Bóng + bloom"],
                  ["high", "Cao (BSL)", "Tia nắng, MSAA"],
                ] as [Quality, string, string][]
              ).map(([q, l, d]) => (
                <button key={q} onClick={() => setQuality(q)} className={"rounded-lg border px-1 py-2 text-center " + (quality === q ? "border-amber-300 bg-amber-300/20" : "border-white/15 bg-white/5")}>
                  <div className="text-sm font-bold">{l}</div>
                  <div className="text-[10px] text-white/60">{d}</div>
                </button>
              ))}
            </div>
            <button onClick={startSolo} className="w-full rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 py-3 text-lg font-black text-black shadow-lg active:scale-95">
              🌍 Tạo thế giới mới
            </button>
            {save && (
              <button onClick={resumeSave} className="mt-2 w-full rounded-xl border border-emerald-400/60 bg-emerald-500/20 py-2.5 font-bold text-emerald-200 active:scale-95">
                ▶ Tiếp tục thế giới đã lưu
              </button>
            )}
          </div>

          <div className="rounded-2xl border border-white/15 bg-slate-900/80 p-4 backdrop-blur">
            <h2 className="mb-3 text-lg font-bold text-sky-300">👥 Chơi cùng bạn bè</h2>
            <p className="mb-3 text-xs text-white/65">Một người tạo phòng và nhận mã 5 ký tự, những người còn lại nhập mã để vào cùng thế giới (tối đa 8 người). Bạn bè nhìn thấy nhau, cùng xây dựng và cùng đánh rồng.</p>
            <button onClick={createRoom} disabled={busy} className="mb-3 w-full rounded-xl bg-gradient-to-r from-sky-400 to-indigo-500 py-3 text-lg font-black text-black shadow-lg active:scale-95 disabled:opacity-50">
              🏠 Tạo phòng mới
            </button>
            <div className="flex gap-2">
              <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={6} placeholder="MÃ PHÒNG" className="w-full rounded-lg border border-white/20 bg-black/40 px-3 py-2 text-center text-lg font-bold tracking-[0.3em] outline-none focus:border-sky-300" />
              <button onClick={joinRoom} disabled={busy} className="shrink-0 rounded-lg bg-sky-500 px-5 font-bold text-black active:scale-95 disabled:opacity-50">
                Vào
              </button>
            </div>
            {error && <div className="mt-2 rounded bg-red-500/20 p-2 text-sm text-red-200">{error}</div>}
            <div className="mt-4 rounded-lg bg-black/30 p-3 text-xs leading-relaxed text-white/70">
              <b className="text-white">Cách chơi trên điện thoại:</b> xoay ngang máy, cần trái để đi, vuốt bên phải để nhìn, nút ⚔️ giữ để đào/đánh, ✋ để đặt khối / ăn / uống / mở rương.
            </div>
          </div>
        </section>

        <section className="grid grid-cols-2 gap-2 md:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.t} className="rounded-xl border border-white/10 bg-slate-900/70 p-3 backdrop-blur">
              <div className="text-2xl">{f.i}</div>
              <div className="text-sm font-bold text-amber-200">{f.t}</div>
              <div className="text-[11px] leading-snug text-white/65">{f.d}</div>
            </div>
          ))}
        </section>
        <footer className="pb-4 text-center text-[11px] text-white/40">Mẹo: giết rồng để lấy Vảy rồng + Xương rồng, chế Kiếm Long Cốt & Giáp vảy rồng. Chú ý đói, khát và cái lạnh ở vùng tuyết!</footer>
      </div>
    </main>
  );
}
