import { ITEMS, I, Recipe, itemDef } from "./items";

export interface Slot {
  id: number;
  n: number;
}

export const MAX_STACK = 64;

export class Inventory {
  slots: (Slot | null)[] = new Array(36).fill(null);
  sel = 0;

  add(id: number, n: number): number {
    let left = n;
    for (const s of this.slots) {
      if (s && s.id === id && s.n < MAX_STACK) {
        const k = Math.min(MAX_STACK - s.n, left);
        s.n += k;
        left -= k;
        if (!left) return 0;
      }
    }
    for (let i = 0; i < this.slots.length && left > 0; i++) {
      if (!this.slots[i]) {
        const k = Math.min(MAX_STACK, left);
        this.slots[i] = { id, n: k };
        left -= k;
      }
    }
    return left;
  }

  count(id: number): number {
    let c = 0;
    for (const s of this.slots) if (s && s.id === id) c += s.n;
    return c;
  }

  remove(id: number, n: number): boolean {
    if (this.count(id) < n) return false;
    let left = n;
    for (let i = this.slots.length - 1; i >= 0 && left > 0; i--) {
      const s = this.slots[i];
      if (s && s.id === id) {
        const k = Math.min(s.n, left);
        s.n -= k;
        left -= k;
        if (s.n <= 0) this.slots[i] = null;
      }
    }
    return true;
  }

  held(): Slot | null {
    return this.slots[this.sel];
  }

  consumeHeld() {
    const s = this.slots[this.sel];
    if (!s) return;
    s.n--;
    if (s.n <= 0) this.slots[this.sel] = null;
  }

  canCraft(r: Recipe): boolean {
    return r.inp.every(([id, n]) => this.count(id) >= n);
  }

  craft(r: Recipe): boolean {
    if (!this.canCraft(r)) return false;
    for (const [id, n] of r.inp) this.remove(id, n);
    this.add(r.out, r.n);
    return true;
  }

  swap(a: number, b: number) {
    const t = this.slots[a];
    this.slots[a] = this.slots[b];
    this.slots[b] = t;
  }

  armor(): number {
    let best = 0;
    for (const s of this.slots) {
      if (s && (s.id === I.ARMOR_IRON || s.id === I.ARMOR_DRAGON)) best = Math.max(best, ITEMS[s.id].armor ?? 0);
    }
    return best;
  }

  toJSON(): ([number, number] | null)[] {
    return this.slots.map((s) => (s ? [s.id, s.n] : null));
  }

  load(d: unknown) {
    if (!Array.isArray(d)) return;
    this.slots = new Array(36).fill(null);
    d.slice(0, 36).forEach((v, i) => {
      if (Array.isArray(v) && typeof v[0] === "number" && typeof v[1] === "number") {
        try {
          itemDef(v[0]);
          this.slots[i] = { id: v[0], n: v[1] };
        } catch {
          /* ignore unknown */
        }
      }
    });
  }
}
