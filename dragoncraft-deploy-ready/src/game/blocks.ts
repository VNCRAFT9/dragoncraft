import { mulberry32 } from "./noise";

export const B = {
  AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, SAND: 4, SNOW: 5, WATER: 6, LOG: 7, LEAVES: 8, PLANKS: 9,
  COBBLE: 10, BRICK: 11, GLASS: 12, IRON: 13, COAL: 14, GOLD: 15, DIAMOND: 16, BEDROCK: 17,
  OBSIDIAN: 18, LANTERN: 19, CHEST: 20, BONE: 21, LAVA: 22, ICE: 23, SPRUCE: 24, CACTUS: 25,
  TABLE: 26, MOSSY: 27, CRYSTAL: 28, SANDSTONE: 29, RED: 30, DARKBRICK: 31, ROOF: 32, GRAVEL: 33,
  SPRUCELOG: 34, GLOW: 35,
} as const;

export interface BlockDef {
  name: string;
  top: number;
  side: number;
  bottom: number;
  solid: boolean;
  opaque: boolean;
  hard: number; // seconds by hand, -1 = unbreakable
  pick?: boolean;
  need?: number; // required pickaxe tier
  light?: number; // emissive strength written into mesh
  liquid?: boolean;
  cut?: boolean;
  drop?: number; // item id (0 = nothing, undefined = itself)
}

export const T = {
  GRASS_TOP: 0, GRASS_SIDE: 1, DIRT: 2, STONE: 3, SAND: 4, SNOW: 5, SNOW_SIDE: 6, WATER: 7,
  LOG_SIDE: 8, LOG_TOP: 9, LEAVES: 10, PLANKS: 11, COBBLE: 12, BRICK: 13, GLASS: 14, IRON: 15,
  COAL: 16, GOLD: 17, DIAMOND: 18, BEDROCK: 19, OBSIDIAN: 20, LANTERN: 21, CHEST_SIDE: 22,
  CHEST_TOP: 23, BONE: 24, LAVA: 25, ICE: 26, SPRUCE: 27, CACTUS_SIDE: 28, CACTUS_TOP: 29,
  TABLE_TOP: 30, TABLE_SIDE: 31, MOSSY: 32, CRYSTAL: 33, SANDSTONE: 34, RED: 35, DARKBRICK: 36,
  ROOF: 37, GRAVEL: 38, SPRUCELOG: 39, GLOW: 40,
  // items
  STICK: 48, PICK_WOOD: 49, PICK_STONE: 50, PICK_IRON: 51, PICK_DRAGON: 52, SWORD_WOOD: 53,
  SWORD_STONE: 54, SWORD_IRON: 55, SWORD_DRAGON: 56, COAL_I: 57, IRON_I: 58, GOLD_I: 59,
  DIAMOND_I: 60, SCALE: 61, DBONE: 62, MEAT: 63, BREAD: 64, APPLE: 65, BOW: 66, ARROW: 67,
  ARMOR_IRON: 68, ARMOR_DRAGON: 69, POTION: 70, SCALE_ICE: 71, SCALE_LIGHT: 72,
} as const;

function d(
  name: string, top: number, side: number, bottom: number, hard: number,
  o: Partial<BlockDef> = {}
): BlockDef {
  return { name, top, side, bottom, solid: true, opaque: true, hard, ...o };
}

export const BLOCKS: BlockDef[] = [];
BLOCKS[B.AIR] = { name: "Không khí", top: 0, side: 0, bottom: 0, solid: false, opaque: false, hard: 0 };
BLOCKS[B.GRASS] = d("Cỏ", T.GRASS_TOP, T.GRASS_SIDE, T.DIRT, 0.6, { drop: B.DIRT });
BLOCKS[B.DIRT] = d("Đất", T.DIRT, T.DIRT, T.DIRT, 0.5);
BLOCKS[B.STONE] = d("Đá", T.STONE, T.STONE, T.STONE, 2.2, { pick: true, drop: B.COBBLE });
BLOCKS[B.SAND] = d("Cát", T.SAND, T.SAND, T.SAND, 0.4);
BLOCKS[B.SNOW] = d("Tuyết", T.SNOW, T.SNOW_SIDE, T.DIRT, 0.4);
BLOCKS[B.WATER] = { name: "Nước", top: T.WATER, side: T.WATER, bottom: T.WATER, solid: false, opaque: false, hard: -2, liquid: true };
BLOCKS[B.LOG] = d("Gỗ", T.LOG_TOP, T.LOG_SIDE, T.LOG_TOP, 1.4);
BLOCKS[B.LEAVES] = d("Lá", T.LEAVES, T.LEAVES, T.LEAVES, 0.25, { opaque: false, cut: true, drop: 0 });
BLOCKS[B.PLANKS] = d("Ván gỗ", T.PLANKS, T.PLANKS, T.PLANKS, 1.2);
BLOCKS[B.COBBLE] = d("Đá cuội", T.COBBLE, T.COBBLE, T.COBBLE, 2.4, { pick: true });
BLOCKS[B.BRICK] = d("Gạch đá", T.BRICK, T.BRICK, T.BRICK, 2.6, { pick: true });
BLOCKS[B.GLASS] = d("Kính", T.GLASS, T.GLASS, T.GLASS, 0.4, { opaque: false, cut: true, drop: 0 });
BLOCKS[B.IRON] = d("Quặng sắt", T.IRON, T.IRON, T.IRON, 3.2, { pick: true, need: 1, drop: 258 });
BLOCKS[B.COAL] = d("Quặng than", T.COAL, T.COAL, T.COAL, 2.8, { pick: true, drop: 257 });
BLOCKS[B.GOLD] = d("Quặng vàng", T.GOLD, T.GOLD, T.GOLD, 3.4, { pick: true, need: 2, drop: 259 });
BLOCKS[B.DIAMOND] = d("Quặng kim cương", T.DIAMOND, T.DIAMOND, T.DIAMOND, 4, { pick: true, need: 2, drop: 260 });
BLOCKS[B.BEDROCK] = d("Đá nền", T.BEDROCK, T.BEDROCK, T.BEDROCK, -1);
BLOCKS[B.OBSIDIAN] = d("Hắc diện thạch", T.OBSIDIAN, T.OBSIDIAN, T.OBSIDIAN, 12, { pick: true, need: 3 });
BLOCKS[B.LANTERN] = d("Đèn lồng", T.LANTERN, T.LANTERN, T.LANTERN, 0.3, { light: 2.2 });
BLOCKS[B.CHEST] = d("Rương", T.CHEST_TOP, T.CHEST_SIDE, T.CHEST_TOP, 1.5, { drop: 0 });
BLOCKS[B.BONE] = d("Khối xương", T.BONE, T.BONE, T.BONE, 1.6, { pick: true });
BLOCKS[B.LAVA] = { name: "Dung nham", top: T.LAVA, side: T.LAVA, bottom: T.LAVA, solid: false, opaque: false, hard: -2, liquid: true, light: 2.2 };
BLOCKS[B.ICE] = d("Băng", T.ICE, T.ICE, T.ICE, 0.6, { opaque: false, cut: false, drop: 0 });
BLOCKS[B.SPRUCE] = d("Lá thông", T.SPRUCE, T.SPRUCE, T.SPRUCE, 0.25, { opaque: false, cut: true, drop: 0 });
BLOCKS[B.CACTUS] = d("Xương rồng", T.CACTUS_TOP, T.CACTUS_SIDE, T.CACTUS_TOP, 0.5);
BLOCKS[B.TABLE] = d("Bàn chế tạo", T.TABLE_TOP, T.TABLE_SIDE, T.PLANKS, 1.3);
BLOCKS[B.MOSSY] = d("Gạch rêu", T.MOSSY, T.MOSSY, T.MOSSY, 2.6, { pick: true });
BLOCKS[B.CRYSTAL] = d("Pha lê", T.CRYSTAL, T.CRYSTAL, T.CRYSTAL, 2, { pick: true, light: 12.9 });
BLOCKS[B.SANDSTONE] = d("Sa thạch", T.SANDSTONE, T.SANDSTONE, T.SANDSTONE, 1.6, { pick: true });
BLOCKS[B.RED] = d("Len đỏ", T.RED, T.RED, T.RED, 0.5);
BLOCKS[B.DARKBRICK] = d("Gạch đen", T.DARKBRICK, T.DARKBRICK, T.DARKBRICK, 3, { pick: true });
BLOCKS[B.ROOF] = d("Ngói", T.ROOF, T.ROOF, T.ROOF, 1.5, { pick: true });
BLOCKS[B.GRAVEL] = d("Sỏi", T.GRAVEL, T.GRAVEL, T.GRAVEL, 0.5);
BLOCKS[B.SPRUCELOG] = d("Gỗ thông", T.LOG_TOP, T.SPRUCELOG, T.LOG_TOP, 1.4);
BLOCKS[B.GLOW] = d("Đá phát sáng", T.GLOW, T.GLOW, T.GLOW, 0.5, { light: 2.4 });

export const BLOCK_COUNT = BLOCKS.length;
export const isSolid = (b: number) => BLOCKS[b].solid;
export const isOpaque = (b: number) => BLOCKS[b].opaque;

// ---------------- Atlas -----------------
export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 8;
export const TILE = 16;

type RGBA = [number, number, number, number?];
const mul = (c: [number, number, number], k: number): [number, number, number] => [
  Math.max(0, Math.min(255, c[0] * k)),
  Math.max(0, Math.min(255, c[1] * k)),
  Math.max(0, Math.min(255, c[2] * k)),
];

let atlasCache: HTMLCanvasElement | null = null;

export function buildAtlas(): HTMLCanvasElement {
  if (atlasCache) return atlasCache;
  const cv = document.createElement("canvas");
  cv.width = ATLAS_COLS * TILE;
  cv.height = ATLAS_ROWS * TILE;
  const ctx = cv.getContext("2d")!;

  const px = (i: number, f: (x: number, y: number, r: () => number) => RGBA) => {
    const r = mulberry32(i * 7919 + 17);
    const img = ctx.createImageData(TILE, TILE);
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) {
        const c = f(x, y, r);
        const o = (y * TILE + x) * 4;
        img.data[o] = c[0];
        img.data[o + 1] = c[1];
        img.data[o + 2] = c[2];
        img.data[o + 3] = c[3] === undefined ? 255 : c[3];
      }
    }
    ctx.putImageData(img, (i % ATLAS_COLS) * TILE, Math.floor(i / ATLAS_COLS) * TILE);
  };
  const base = (col: [number, number, number], vr: number) => (_x: number, _y: number, r: () => number): RGBA =>
    mul(col, 1 + (r() - 0.5) * vr);

  px(T.GRASS_TOP, base([92, 160, 58], 0.28));
  px(T.GRASS_SIDE, (x, y, r) => {
    const edge = 3 + (r() < 0.5 ? 1 : 0) + (x % 3 === 0 ? 1 : 0);
    return y < edge ? mul([92, 160, 58], 1 + (r() - 0.5) * 0.28) : mul([134, 96, 67], 1 + (r() - 0.5) * 0.3);
  });
  px(T.DIRT, base([134, 96, 67], 0.32));
  px(T.STONE, base([128, 128, 134], 0.24));
  px(T.SAND, base([221, 207, 152], 0.13));
  px(T.SNOW, base([244, 248, 255], 0.06));
  px(T.SNOW_SIDE, (_x, y, r) => (y < 4 + (r() < 0.4 ? 1 : 0) ? mul([244, 248, 255], 1 + (r() - 0.5) * 0.06) : mul([134, 96, 67], 1 + (r() - 0.5) * 0.3)));
  px(T.WATER, base([60, 120, 200], 0.1));
  px(T.LOG_SIDE, (x, _y, r) => mul([104, 78, 46], (x % 4 === 0 ? 0.72 : 1) * (1 + (r() - 0.5) * 0.22)));
  px(T.LOG_TOP, (x, y) => {
    const dd = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
    if (dd > 6.5) return mul([104, 78, 46], 0.9);
    return Math.floor(dd) % 2 === 0 ? [176, 138, 84] : [148, 112, 64];
  });
  px(T.LEAVES, (_x, _y, r) => (r() < 0.2 ? [0, 0, 0, 0] : mul([54, 132, 46], 0.7 + r() * 0.6)));
  px(T.PLANKS, (x, y, r) => mul([170, 132, 82], (y % 4 === 3 ? 0.78 : 1) * ((x + Math.floor(y / 4) * 5) % 8 === 0 ? 0.85 : 1) * (1 + (r() - 0.5) * 0.12)));
  px(T.COBBLE, (x, y, r) => {
    const h = ((x >> 2) * 31 + (y >> 2) * 17) % 5;
    return mul([126, 126, 130], (0.78 + h * 0.07) * (1 + (r() - 0.5) * 0.14) * (x % 4 === 0 || y % 4 === 0 ? 0.82 : 1));
  });
  px(T.BRICK, (x, y, r) => {
    const row = Math.floor(y / 4);
    const off = row % 2 === 0 ? 0 : 4;
    const mortar = y % 4 === 3 || (x + off) % 8 === 0;
    return mortar ? mul([86, 86, 92], 1 + (r() - 0.5) * 0.1) : mul([142, 140, 148], 1 + (r() - 0.5) * 0.14);
  });
  px(T.GLASS, (x, y, r) => {
    const border = x === 0 || y === 0 || x === 15 || y === 15;
    if (border) return [200, 230, 245, 255];
    if ((x === 3 && y > 2 && y < 7) || (x === 4 && y === 3)) return [255, 255, 255, 255];
    return r() < 0.01 ? [200, 230, 245, 255] : [180, 220, 240, 0];
  });
  const ore = (i: number, c: [number, number, number]) =>
    px(i, (x, y, r) => {
      const blob = ((x * 7 + y * 13 + ((x >> 2) * 5)) % 9 === 0) || ((x * 3 + y * 5) % 11 === 0 && r() < 0.8);
      return blob ? mul(c, 0.85 + r() * 0.3) : mul([128, 128, 134], 1 + (r() - 0.5) * 0.24);
    });
  ore(T.IRON, [222, 174, 140]);
  ore(T.COAL, [30, 30, 34]);
  ore(T.GOLD, [250, 214, 60]);
  ore(T.DIAMOND, [80, 235, 235]);
  px(T.BEDROCK, base([50, 50, 54], 0.9));
  px(T.OBSIDIAN, (x, y, r) => ((x + y * 2) % 7 === 0 ? mul([110, 50, 170], 0.8 + r() * 0.4) : mul([26, 12, 44], 1 + (r() - 0.5) * 0.5)));
  px(T.LANTERN, (x, y, r) => {
    const frame = x < 2 || x > 13 || y < 2 || y > 13 || x === 7 || x === 8;
    return frame ? mul([60, 44, 30], 1 + r() * 0.2) : mul([255, 205, 100], 0.85 + r() * 0.3);
  });
  px(T.CHEST_SIDE, (x, y, r) => {
    if (y === 6 || y === 7) return [60, 40, 20];
    if ((x === 7 || x === 8) && y > 4 && y < 10) return [220, 200, 80];
    return mul([150, 100, 50], 1 + (r() - 0.5) * 0.2);
  });
  px(T.CHEST_TOP, (x, y, r) => (x === 0 || y === 0 || x === 15 || y === 15 ? [70, 46, 22] : mul([160, 108, 54], 1 + (r() - 0.5) * 0.15)));
  px(T.BONE, (x, y, r) => (y % 5 === 4 ? mul([200, 195, 175], 1) : mul([238, 233, 212], 1 + (r() - 0.5) * 0.1 - (x % 8 === 0 ? 0.08 : 0))));
  px(T.LAVA, (x, y, r) => {
    const v = (Math.sin(x * 0.9 + y * 0.4) + Math.sin(y * 1.1 - x * 0.3) + 2) / 4;
    return [230 + v * 25, 80 + v * 140 + r() * 20, 10 + v * 30];
  });
  px(T.ICE, (x, y, r) => ((x + y) % 7 === 0 ? [215, 240, 255] : mul([150, 200, 240], 1 + (r() - 0.5) * 0.1)));
  px(T.SPRUCE, (_x, _y, r) => (r() < 0.18 ? [0, 0, 0, 0] : mul([36, 92, 58], 0.7 + r() * 0.6)));
  px(T.CACTUS_SIDE, (x, y, r) => ((x % 4 === 1 && y % 3 === 0) ? [230, 230, 190] : mul([58, 128, 50], x % 5 === 0 ? 0.75 : 1 + (r() - 0.5) * 0.15)));
  px(T.CACTUS_TOP, (x, y, r) => (x === 0 || y === 0 || x === 15 || y === 15 ? [40, 100, 36] : mul([70, 150, 60], 1 + (r() - 0.5) * 0.15)));
  px(T.TABLE_TOP, (x, y, r) => ((x % 5 === 0 || y % 5 === 0) ? [90, 60, 30] : mul([180, 140, 90], 1 + (r() - 0.5) * 0.1)));
  px(T.TABLE_SIDE, (x, y, r) => (y < 4 ? mul([110, 70, 40], 1 + r() * 0.1) : mul([170, 132, 82], (x === 7 ? 0.7 : 1) * (1 + (r() - 0.5) * 0.12))));
  px(T.MOSSY, (x, y, r) => {
    const row = Math.floor(y / 4);
    const off = row % 2 === 0 ? 0 : 4;
    const mortar = y % 4 === 3 || (x + off) % 8 === 0;
    const moss = ((x * 5 + y * 3) % 7 < 3) && r() < 0.8;
    const c: [number, number, number] = moss ? [70, 118, 56] : mortar ? [80, 84, 82] : [128, 134, 130];
    return mul(c, 1 + (r() - 0.5) * 0.18);
  });
  px(T.CRYSTAL, (x, y, r) => {
    const f = ((x + y) % 5 === 0) ? 1.35 : ((x - y + 16) % 6 === 0 ? 0.7 : 1);
    return mul([170, 100, 240], f * (1 + (r() - 0.5) * 0.15));
  });
  px(T.SANDSTONE, (x, y, r) => mul([216, 198, 142], (y % 5 === 4 ? 0.85 : 1) * (1 + (r() - 0.5) * 0.08)));
  px(T.RED, (x, y, r) => mul([184, 42, 44], ((x + y) % 4 === 0 ? 0.88 : 1) * (1 + (r() - 0.5) * 0.1)));
  px(T.DARKBRICK, (x, y, r) => {
    const row = Math.floor(y / 4);
    const off = row % 2 === 0 ? 0 : 4;
    const mortar = y % 4 === 3 || (x + off) % 8 === 0;
    return mortar ? [30, 28, 38] : mul([64, 60, 76], 1 + (r() - 0.5) * 0.18);
  });
  px(T.ROOF, (x, y, r) => mul([156, 62, 52], ((y % 4 === 3) ? 0.7 : 1) * ((x + (Math.floor(y / 4) % 2) * 4) % 8 === 0 ? 0.85 : 1) * (1 + (r() - 0.5) * 0.1)));
  px(T.GRAVEL, (x, y, r) => mul([132, 128, 124], ((x * 3 + y * 7) % 5 === 0 ? 0.7 : 1) * (0.8 + r() * 0.4)));
  px(T.SPRUCELOG, (x, _y, r) => mul([72, 54, 34], (x % 4 === 0 ? 0.7 : 1) * (1 + (r() - 0.5) * 0.2)));
  px(T.GLOW, (x, y, r) => mul([255, 226, 140], ((x * 5 + y * 3) % 6 === 0 ? 0.7 : 1) * (0.85 + r() * 0.25)));

  // ---- items (canvas primitives)
  const rect = (i: number, c: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = c;
    ctx.fillRect((i % ATLAS_COLS) * TILE + x, Math.floor(i / ATLAS_COLS) * TILE + y, w, h);
  };
  const diag = (i: number, c: string, x0: number, y0: number, len: number, w = 1) => {
    for (let k = 0; k < len; k++) rect(i, c, x0 + k, y0 - k, w, w);
  };
  const stick = (i: number) => diag(i, "#8a6330", 3, 13, 10, 2);
  stick(T.STICK);
  const pick = (i: number, c: string, dark: string) => {
    diag(i, "#8a6330", 3, 13, 10, 2);
    rect(i, c, 5, 2, 8, 2);
    rect(i, c, 4, 4, 2, 2);
    rect(i, c, 12, 4, 2, 3);
    rect(i, dark, 5, 4, 1, 1);
    rect(i, dark, 12, 6, 2, 1);
  };
  pick(T.PICK_WOOD, "#b58a4e", "#6e4e22");
  pick(T.PICK_STONE, "#9a9aa0", "#5a5a60");
  pick(T.PICK_IRON, "#e8e8ee", "#8a8a96");
  pick(T.PICK_DRAGON, "#e0402a", "#701810");
  const sword = (i: number, c: string, dark: string) => {
    diag(i, c, 5, 10, 9, 2);
    diag(i, dark, 5, 11, 8, 1);
    diag(i, "#5a3a14", 2, 14, 3, 2);
    rect(i, "#c8a040", 3, 9, 4, 2);
    rect(i, "#c8a040", 5, 11, 2, 4);
  };
  sword(T.SWORD_WOOD, "#b58a4e", "#6e4e22");
  sword(T.SWORD_STONE, "#a8a8b0", "#606068");
  sword(T.SWORD_IRON, "#f0f0f8", "#9090a0");
  sword(T.SWORD_DRAGON, "#ff5a30", "#8a1c10");
  const gem = (i: number, c: string, hl: string) => {
    rect(i, c, 5, 4, 6, 8);
    rect(i, c, 4, 6, 8, 4);
    rect(i, hl, 6, 5, 2, 2);
  };
  gem(T.COAL_I, "#2a2a30", "#555560");
  gem(T.DIAMOND_I, "#4be8e8", "#d8ffff");
  const ingot = (i: number, c: string, hl: string) => {
    rect(i, c, 3, 7, 10, 5);
    rect(i, hl, 3, 7, 10, 1);
    rect(i, hl, 4, 6, 8, 1);
  };
  ingot(T.IRON_I, "#c8c8d0", "#f4f4fa");
  ingot(T.GOLD_I, "#e8b820", "#fff0a0");
  const scale = (i: number, c: string, hl: string) => {
    rect(i, c, 4, 3, 8, 10);
    rect(i, c, 3, 5, 10, 6);
    rect(i, hl, 5, 5, 3, 3);
    rect(i, "rgba(0,0,0,0.25)", 4, 11, 8, 2);
  };
  scale(T.SCALE, "#d42a20", "#ff9a60");
  scale(T.SCALE_ICE, "#7ac4f0", "#e8faff");
  scale(T.SCALE_LIGHT, "#7a3ad0", "#f0d060");
  rect(T.DBONE, "#efe9d4", 6, 2, 4, 12);
  rect(T.DBONE, "#efe9d4", 4, 1, 3, 3);
  rect(T.DBONE, "#efe9d4", 9, 1, 3, 3);
  rect(T.DBONE, "#efe9d4", 4, 12, 3, 3);
  rect(T.DBONE, "#efe9d4", 9, 12, 3, 3);
  rect(T.MEAT, "#b02e2e", 3, 4, 9, 7);
  rect(T.MEAT, "#e86a6a", 4, 5, 4, 3);
  rect(T.MEAT, "#efe9d4", 11, 9, 3, 5);
  rect(T.BREAD, "#c8903c", 2, 6, 12, 6);
  rect(T.BREAD, "#e8b45a", 3, 6, 10, 2);
  rect(T.BREAD, "#8a5a1c", 5, 9, 1, 2);
  rect(T.BREAD, "#8a5a1c", 9, 9, 1, 2);
  rect(T.APPLE, "#d02020", 4, 5, 8, 8);
  rect(T.APPLE, "#f06060", 5, 6, 2, 2);
  rect(T.APPLE, "#5a3a14", 7, 2, 2, 3);
  rect(T.APPLE, "#3a9a30", 9, 2, 3, 2);
  // bow
  for (let k = 0; k < 12; k++) {
    const xx = 4 + Math.round(Math.sin((k / 11) * Math.PI) * 5);
    rect(T.BOW, "#8a5a24", xx, 2 + k, 2, 1);
  }
  rect(T.BOW, "#e8e8e8", 4, 2, 1, 12);
  diag(T.ARROW, "#8a6330", 3, 13, 10, 1);
  rect(T.ARROW, "#d8d8e0", 12, 2, 3, 3);
  rect(T.ARROW, "#e8e8e8", 2, 12, 3, 3);
  const armor = (i: number, c: string, hl: string) => {
    rect(i, c, 3, 3, 10, 10);
    rect(i, "rgba(0,0,0,0)", 6, 3, 4, 2);
    ctx.clearRect((i % ATLAS_COLS) * TILE + 6, Math.floor(i / ATLAS_COLS) * TILE + 3, 4, 2);
    rect(i, hl, 4, 5, 3, 4);
    rect(i, hl, 9, 5, 3, 4);
    rect(i, "rgba(0,0,0,0.25)", 3, 11, 10, 2);
  };
  armor(T.ARMOR_IRON, "#b8b8c4", "#f0f0fa");
  armor(T.ARMOR_DRAGON, "#c02a1c", "#ff9060");
  rect(T.POTION, "#e8e8f0", 6, 2, 4, 3);
  rect(T.POTION, "#d03a5a", 4, 6, 8, 8);
  rect(T.POTION, "#ff8aa0", 5, 7, 2, 3);

  atlasCache = cv;
  return cv;
}

export function tileUV(tile: number): [number, number, number, number] {
  const col = tile % ATLAS_COLS;
  const row = Math.floor(tile / ATLAS_COLS);
  const e = 0.0015;
  const u0 = col / ATLAS_COLS + e / ATLAS_COLS;
  const u1 = (col + 1) / ATLAS_COLS - e / ATLAS_COLS;
  const v1 = 1 - row / ATLAS_ROWS - e / ATLAS_ROWS;
  const v0 = 1 - (row + 1) / ATLAS_ROWS + e / ATLAS_ROWS;
  return [u0, v0, u1, v1];
}
