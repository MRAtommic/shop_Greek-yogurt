import { db } from "./db";
import type { CupInput, CupSnap, Item, OrderRow } from "./shared";

export class ValidationError extends Error {}

export function allItems(): Item[] {
  return db().prepare("SELECT * FROM items ORDER BY kind, sort, id").all() as unknown as Item[];
}

/** Validate a cart and compute authoritative prices on the server. */
export function priceCups(cups: CupInput[], fruitsPerCup: number): { snaps: CupSnap[]; total: number } {
  if (!Array.isArray(cups) || cups.length === 0) throw new ValidationError("ตะกร้าว่างเปล่า");
  if (cups.length > 30) throw new ValidationError("สั่งได้สูงสุด 30 ถ้วยต่อออเดอร์");
  const items = allItems();
  const byId = new Map(items.map((i) => [i.id, i]));
  const snaps: CupSnap[] = [];
  let total = 0;

  for (const c of cups) {
    const size = byId.get(Number(c.sizeId));
    if (!size || size.kind !== "size" || !size.available) throw new ValidationError("ไซส์ที่เลือกไม่พร้อมขาย");
    const qty = Math.floor(Number(c.qty));
    if (!(qty >= 1 && qty <= 20)) throw new ValidationError("จำนวนถ้วยไม่ถูกต้อง");

    if (!Array.isArray(c.fruits) || c.fruits.length !== fruitsPerCup)
      throw new ValidationError(`ต้องเลือกผลไม้ให้ครบ ${fruitsPerCup} อย่าง`);
    const fruitNames = c.fruits.map((fid) => {
      const f = byId.get(Number(fid));
      if (!f || f.kind !== "fruit") throw new ValidationError("ผลไม้ไม่ถูกต้อง");
      if (!f.available) throw new ValidationError(`${f.name} หมดชั่วคราว`);
      return f.name;
    });

    const g = byId.get(Number(c.granolaId));
    if (!g || g.kind !== "granola") throw new ValidationError("กรุณาเลือกกราโนล่า");
    if (!g.available) throw new ValidationError(`${g.name} หมดชั่วคราว`);

    const addons: CupSnap["addons"] = [];
    for (const a of c.addons ?? []) {
      const ad = byId.get(Number(a.id));
      if (!ad || ad.kind !== "addon") throw new ValidationError("Add-on ไม่ถูกต้อง");
      if (!ad.available) throw new ValidationError(`${ad.name} หมดชั่วคราว`);
      let pick: string | undefined;
      if (ad.pick_from) {
        const p = byId.get(Number(a.pick));
        if (!p || p.kind !== ad.pick_from) throw new ValidationError(`กรุณาเลือกชนิดสำหรับ ${ad.name}`);
        if (!p.available) throw new ValidationError(`${p.name} หมดชั่วคราว`);
        pick = p.name;
      }
      addons.push({ name: ad.name, price: ad.price, pick });
    }

    const unit = size.price + addons.reduce((s, a) => s + a.price, 0);
    total += unit * qty;
    snaps.push({ size: size.name, grams: size.grams, fruits: fruitNames, granola: g.name, addons, qty, unit });
  }
  return { snaps, total };
}

type RawOrder = Omit<OrderRow, "items"> & { items: string };

export function parseOrder(r: RawOrder): OrderRow {
  return { ...r, items: JSON.parse(r.items) as CupSnap[] };
}

const ORDER_SELECT = `
  SELECT o.*, s.date AS slot_date, s.time AS slot_time
  FROM orders o JOIN slots s ON s.id = o.slot_id
`;

export function getOrderByCode(code: string): OrderRow | null {
  const r = db().prepare(`${ORDER_SELECT} WHERE o.code = ?`).get(code.toUpperCase()) as RawOrder | undefined;
  return r ? parseOrder(r) : null;
}

export function listOrders(where: string, ...params: (string | number)[]): OrderRow[] {
  const rows = db().prepare(`${ORDER_SELECT} ${where}`).all(...params) as unknown as RawOrder[];
  return rows.map(parseOrder);
}
