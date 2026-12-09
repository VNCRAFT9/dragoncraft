import { B, BLOCKS, T } from "./blocks";

export const I = {
  STICK: 256, COAL: 257, IRON: 258, GOLD: 259, DIAMOND: 260,
  PICK_WOOD: 261, PICK_STONE: 262, PICK_IRON: 263, PICK_DRAGON: 264,
  SWORD_WOOD: 265, SWORD_STONE: 266, SWORD_IRON: 267, SWORD_DRAGON: 268,
  SCALE: 269, SCALE_ICE: 270, SCALE_LIGHT: 271, DBONE: 272,
  MEAT: 273, BREAD: 274, APPLE: 275, BOW: 276, ARROW: 277,
  ARMOR_IRON: 278, ARMOR_DRAGON: 279, POTION: 280,
} as const;

export type ItemKind = "block" | "mat" | "pick" | "sword" | "food" | "bow" | "arrow" | "armor" | "potion";

export interface ItemDef {
  name: string;
  tile: number;
  kind: ItemKind;
  tier?: number;
  speed?: number;
  dmg?: number;
  food?: number;
  armor?: number;
  desc?: string;
}

export const ITEMS: Record<number, ItemDef> = {};
const add = (id: number, name: string, tile: number, kind: ItemKind, o: Partial<ItemDef> = {}) => {
  ITEMS[id] = { name, tile, kind, ...o };
};
add(I.STICK, "Que gỗ", T.STICK, "mat");
add(I.COAL, "Than", T.COAL_I, "mat");
add(I.IRON, "Thỏi sắt", T.IRON_I, "mat");
add(I.GOLD, "Thỏi vàng", T.GOLD_I, "mat");
add(I.DIAMOND, "Kim cương", T.DIAMOND_I, "mat");
add(I.PICK_WOOD, "Cuốc gỗ", T.PICK_WOOD, "pick", { tier: 0, speed: 2.2 });
add(I.PICK_STONE, "Cuốc đá", T.PICK_STONE, "pick", { tier: 1, speed: 3.8 });
add(I.PICK_IRON, "Cuốc sắt", T.PICK_IRON, "pick", { tier: 2, speed: 6.5 });
add(I.PICK_DRAGON, "Cuốc xương rồng", T.PICK_DRAGON, "pick", { tier: 3, speed: 12 });
add(I.SWORD_WOOD, "Kiếm gỗ", T.SWORD_WOOD, "sword", { dmg: 4 });
add(I.SWORD_STONE, "Kiếm đá", T.SWORD_STONE, "sword", { dmg: 5 });
add(I.SWORD_IRON, "Kiếm sắt", T.SWORD_IRON, "sword", { dmg: 7 });
add(I.SWORD_DRAGON, "Kiếm Long Cốt", T.SWORD_DRAGON, "sword", { dmg: 16, desc: "Vũ khí săn rồng" });
add(I.SCALE, "Vảy rồng lửa", T.SCALE, "mat");
add(I.SCALE_ICE, "Vảy rồng băng", T.SCALE_ICE, "mat");
add(I.SCALE_LIGHT, "Vảy rồng sét", T.SCALE_LIGHT, "mat");
add(I.DBONE, "Xương rồng", T.DBONE, "mat");
add(I.MEAT, "Thịt sống", T.MEAT, "food", { food: 5 });
add(I.BREAD, "Bánh mì", T.BREAD, "food", { food: 7 });
add(I.APPLE, "Táo", T.APPLE, "food", { food: 3 });
add(I.BOW, "Cung", T.BOW, "bow");
add(I.ARROW, "Mũi tên", T.ARROW, "arrow");
add(I.ARMOR_IRON, "Giáp sắt", T.ARMOR_IRON, "armor", { armor: 0.35, desc: "Giảm 35% sát thương, giữ ấm" });
add(I.ARMOR_DRAGON, "Giáp vảy rồng", T.ARMOR_DRAGON, "armor", { armor: 0.65, desc: "Giảm 65% sát thương, chống lửa" });
add(I.POTION, "Thuốc hồi máu", T.POTION, "potion");

export function itemDef(id: number): ItemDef {
  const it = ITEMS[id];
  if (it) return it;
  const b = BLOCKS[id];
  const tile = id === B.GRASS ? b.top : id === B.LOG ? b.side : b.side;
  return { name: b.name, tile, kind: "block" };
}

export interface Recipe {
  out: number;
  n: number;
  inp: [number, number][];
}

export const RECIPES: Recipe[] = [
  { out: B.PLANKS, n: 4, inp: [[B.LOG, 1]] },
  { out: B.PLANKS, n: 4, inp: [[B.SPRUCELOG, 1]] },
  { out: I.STICK, n: 4, inp: [[B.PLANKS, 2]] },
  { out: B.LANTERN, n: 2, inp: [[I.COAL, 1], [I.STICK, 1]] },
  { out: I.PICK_WOOD, n: 1, inp: [[B.PLANKS, 3], [I.STICK, 2]] },
  { out: I.PICK_STONE, n: 1, inp: [[B.COBBLE, 3], [I.STICK, 2]] },
  { out: I.PICK_IRON, n: 1, inp: [[I.IRON, 3], [I.STICK, 2]] },
  { out: I.SWORD_WOOD, n: 1, inp: [[B.PLANKS, 2], [I.STICK, 1]] },
  { out: I.SWORD_STONE, n: 1, inp: [[B.COBBLE, 2], [I.STICK, 1]] },
  { out: I.SWORD_IRON, n: 1, inp: [[I.IRON, 2], [I.STICK, 1]] },
  { out: I.BOW, n: 1, inp: [[I.STICK, 3], [B.PLANKS, 2]] },
  { out: I.ARROW, n: 6, inp: [[I.STICK, 1], [I.COAL, 1]] },
  { out: B.BRICK, n: 4, inp: [[B.COBBLE, 4]] },
  { out: B.GLASS, n: 2, inp: [[B.SAND, 2], [I.COAL, 1]] },
  { out: B.TABLE, n: 1, inp: [[B.PLANKS, 4]] },
  { out: B.CHEST, n: 1, inp: [[B.PLANKS, 8]] },
  { out: I.ARMOR_IRON, n: 1, inp: [[I.IRON, 8]] },
  { out: I.SWORD_DRAGON, n: 1, inp: [[I.DBONE, 2], [I.SCALE, 2], [I.STICK, 1]] },
  { out: I.SWORD_DRAGON, n: 1, inp: [[I.DBONE, 2], [I.SCALE_ICE, 2], [I.STICK, 1]] },
  { out: I.SWORD_DRAGON, n: 1, inp: [[I.DBONE, 2], [I.SCALE_LIGHT, 2], [I.STICK, 1]] },
  { out: I.PICK_DRAGON, n: 1, inp: [[I.DBONE, 2], [I.IRON, 2], [I.STICK, 1]] },
  { out: I.ARMOR_DRAGON, n: 1, inp: [[I.SCALE, 6], [I.IRON, 2]] },
  { out: I.ARMOR_DRAGON, n: 1, inp: [[I.SCALE_ICE, 6], [I.IRON, 2]] },
  { out: I.ARMOR_DRAGON, n: 1, inp: [[I.SCALE_LIGHT, 6], [I.IRON, 2]] },
];

/** Loot per chest (deterministic from a random number). */
export function rollLoot(r: () => number, tier: number): [number, number][] {
  const out: [number, number][] = [];
  const pool: [number, number, number, number][] = [
    // id, min, max, weight
    [I.BREAD, 2, 5, 10], [I.MEAT, 2, 4, 6], [I.APPLE, 2, 4, 6], [I.ARROW, 6, 16, 8],
    [I.COAL, 3, 8, 8], [I.IRON, 2, 6, 8], [I.GOLD, 1, 4, 4], [I.STICK, 4, 8, 5],
    [B.LANTERN, 2, 6, 6], [I.POTION, 1, 2, 5], [I.SWORD_STONE, 1, 1, 3],
  ];
  if (tier >= 1) pool.push([I.SWORD_IRON, 1, 1, 4], [I.PICK_IRON, 1, 1, 4], [I.ARMOR_IRON, 1, 1, 3], [I.DIAMOND, 1, 3, 3], [I.BOW, 1, 1, 4]);
  if (tier >= 2) pool.push([I.DBONE, 1, 3, 6], [I.SCALE, 1, 3, 4], [I.SCALE_ICE, 1, 2, 3], [I.SCALE_LIGHT, 1, 2, 3], [I.ARMOR_DRAGON, 1, 1, 1], [I.POTION, 2, 4, 5]);
  const total = pool.reduce((a, p) => a + p[3], 0);
  const picks = 3 + Math.floor(r() * (3 + tier));
  for (let i = 0; i < picks; i++) {
    let x = r() * total;
    for (const p of pool) {
      x -= p[3];
      if (x <= 0) {
        out.push([p[0], p[1] + Math.floor(r() * (p[2] - p[1] + 1))]);
        break;
      }
    }
  }
  return out;
}
