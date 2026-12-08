import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { bkk, addDays, type Dorm } from "./shared";

const DATA_DIR = path.join(process.cwd(), "data");
export const SLIP_DIR = path.join(DATA_DIR, "slips");

type G = typeof globalThis & { __yg_db?: DatabaseSync };
const g = globalThis as G;

export function db(): DatabaseSync {
  if (!g.__yg_db) {
    fs.mkdirSync(SLIP_DIR, { recursive: true });
    const d = new DatabaseSync(path.join(DATA_DIR, "yogreek.db"));
    d.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    init(d);
    g.__yg_db = d;
  }
  return g.__yg_db;
}

function init(d: DatabaseSync) {
  d.exec(`
    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kind TEXT NOT NULL,
      name TEXT NOT NULL,
      emoji TEXT NOT NULL DEFAULT '',
      price INTEGER NOT NULL DEFAULT 0,
      available INTEGER NOT NULL DEFAULT 1,
      sort INTEGER NOT NULL DEFAULT 0,
      image TEXT,
      pick_from TEXT,
      grams INTEGER,
      note TEXT
    );
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS slots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      time TEXT NOT NULL,
      open INTEGER NOT NULL DEFAULT 1,
      is_demo INTEGER NOT NULL DEFAULT 0,
      UNIQUE(date, time)
    );
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      nickname TEXT NOT NULL,
      contact_type TEXT,
      contact TEXT,
      phone TEXT NOT NULL,
      dorm TEXT NOT NULL,
      spot TEXT NOT NULL,
      lat REAL,
      lng REAL,
      note TEXT,
      admin_note TEXT,
      slot_id INTEGER NOT NULL REFERENCES slots(id),
      items TEXT NOT NULL,
      total INTEGER NOT NULL,
      status TEXT NOT NULL,
      has_slip INTEGER NOT NULL DEFAULT 0,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_orders_slot ON orders(slot_id);
  `);

  const count = (d.prepare("SELECT COUNT(*) AS c FROM items").get() as { c: number }).c;
  if (count === 0) seed(d);
  d.prepare("UPDATE settings SET value = ? WHERE key = 'shop_tagline' AND value = ?")
    .run("โฮมเมดเนื้อแน่น ทำสดใหม่ทุกวัน", "โฮมเมด by yogreek._yo");
}

// ---------- settings ----------
export type Settings = {
  shop_name: string;
  shop_handle: string;
  shop_tagline: string;
  announcement: string;
  shop_open: string; // "1" | "0"
  closed_message: string;
  promptpay_id: string;
  promptpay_name: string;
  admin_pin: string;
  auth_secret: string;
  lat: string;
  lng: string;
  radius_km: string;
  dorms: string; // JSON Dorm[]
  fruits_per_cup: string;
  google_maps_key: string;
};

export function getSettings(): Settings {
  const rows = db().prepare("SELECT key, value FROM settings").all() as { key: string; value: string }[];
  const o: Record<string, string> = {};
  for (const r of rows) o[r.key] = r.value;
  return o as unknown as Settings;
}

export function setSetting(key: string, value: string) {
  db()
    .prepare("INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .run(key, value);
}

export function getDorms(s: Settings = getSettings()): Dorm[] {
  try {
    const arr = JSON.parse(s.dorms || "[]");
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function publicSettings(s: Settings = getSettings()) {
  return {
    shop_name: s.shop_name,
    shop_handle: s.shop_handle,
    shop_tagline: s.shop_tagline,
    announcement: s.announcement,
    shop_open: s.shop_open === "1",
    closed_message: s.closed_message,
    promptpay_name: s.promptpay_name,
    lat: Number(s.lat),
    lng: Number(s.lng),
    radius_km: Number(s.radius_km),
    dorms: getDorms(s),
    fruits_per_cup: Number(s.fruits_per_cup) || 3,
    google_maps_key: s.google_maps_key ?? "",
  };
}

// ---------- seed ----------
function seed(d: DatabaseSync) {
  const insItem = d.prepare(
    "INSERT INTO items(kind,name,emoji,price,available,sort,image,pick_from,grams,note) VALUES(?,?,?,?,?,?,?,?,?,?)"
  );
  insItem.run("size", "Size S", "🥣", 59, 1, 1, "/images/size-s-base.jpg", null, 40, "กรีกโยเกิร์ต 40 กรัม");
  insItem.run("size", "Size M", "🥣", 79, 1, 2, "/images/size-m-base.jpg", null, 70, "กรีกโยเกิร์ต 70 กรัม");

  const fruits: [string, string][] = [
    ["บลูเบอร์รี่", "🫐"],
    ["สตรอว์เบอร์รี่", "🍓"],
    ["องุ่นไชมัสเคส", "🍇"],
    ["กล้วย", "🍌"],
    ["กีวี่", "🥝"],
    ["แอปเปิ้ล", "🍎"],
    ["ส้ม", "🍊"],
  ];
  fruits.forEach(([n, e], i) => insItem.run("fruit", n, e, 0, 1, i + 1, null, null, null, null));

  insItem.run("granola", "บิสคอฟ", "🍪", 0, 1, 1, "/images/granola-biscoff.jpg", null, null, null);
  insItem.run("granola", "กราโนล่าน้ำผึ้ง", "🍯", 0, 1, 2, "/images/granola-honey.jpg", null, null, null);

  insItem.run("addon", "เพิ่มกราโนล่า", "➕", 10, 1, 1, null, "granola", null, "เลือกชนิดกราโนล่าที่อยากเพิ่ม");

  const defaults: Record<string, string> = {
    shop_name: "กรีกโยเกิร์ต",
    shop_handle: "@yogreek._yogurt",
    shop_tagline: "โฮมเมดเนื้อแน่น ทำสดใหม่ทุกวัน",
    announcement: "ส่งฟรีทุกหอ · แถมน้ำผึ้ง 1 กระปุก (15 กรัม) ทุกออเดอร์",
    shop_open: "1",
    closed_message: "ร้านพักผ่อนชั่วคราวนะคะ กลับมาเปิดรับออเดอร์เร็วๆ นี้",
    promptpay_id: "0812345678",
    promptpay_name: "yogreek._yogurt",
    admin_pin: "1234",
    auth_secret: crypto.randomBytes(32).toString("hex"),
    lat: "13.7563",
    lng: "100.5018",
    radius_km: "5",
    fruits_per_cup: "3",
    google_maps_key: "",
    dorms: JSON.stringify([
      { name: "หอพักตัวอย่าง A", lat: 13.7571, lng: 100.5032 },
      { name: "หอพักตัวอย่าง B", lat: 13.7548, lng: 100.4995 },
      { name: "หอพักตัวอย่าง C", lat: 13.7589, lng: 100.5011 },
    ] satisfies Dorm[]),
  };
  const insSet = d.prepare("INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)");
  for (const [k, v] of Object.entries(defaults)) insSet.run(k, v);

  // ----- demo slots (relative to now so the priority queue is visibly alive) -----
  const insSlot = d.prepare("INSERT OR IGNORE INTO slots(date,time,open,is_demo) VALUES(?,?,1,1)");
  const now = Date.now();
  const offsets = [35, 120, 240];
  for (const off of offsets) {
    const t = new Date(Math.ceil((now + off * 60000) / 300000) * 300000);
    const b = bkk(t);
    insSlot.run(b.date, b.time);
  }
  const today = bkk().date;
  for (const dd of [addDays(today, 1), addDays(today, 2)]) {
    for (const t of ["11:30", "15:00", "18:00"]) insSlot.run(dd, t);
  }

  seedDemoOrders(d, offsets, now);
}

function seedDemoOrders(d: DatabaseSync, offsets: number[], now: number) {
  const item = (kind: string, name: string) =>
    (d.prepare("SELECT * FROM items WHERE kind=? AND name=?").get(kind, name) as { id: number; name: string; price: number; grams: number | null });
  const S = item("size", "Size S");
  const M = item("size", "Size M");
  const f = (n: string) => item("fruit", n);
  const gran = (n: string) => item("granola", n);
  const addon = item("addon", "เพิ่มกราโนล่า");

  const slotIdAt = (off: number) => {
    const t = new Date(Math.ceil((now + off * 60000) / 300000) * 300000);
    const b = bkk(t);
    return (d.prepare("SELECT id FROM slots WHERE date=? AND time=?").get(b.date, b.time) as { id: number }).id;
  };

  type Snap = { size: string; grams: number | null; fruits: string[]; granola: string; addons: { name: string; price: number; pick?: string }[]; qty: number; unit: number };
  const cup = (size: typeof S, fruits: string[], granola: string, extra?: string, qty = 1): Snap => {
    const addons = extra ? [{ name: addon.name, price: addon.price, pick: extra }] : [];
    return { size: size.name, grams: size.grams, fruits, granola, addons, qty, unit: size.price + addons.reduce((s, a) => s + a.price, 0) };
  };
  void f; void gran;

  const demo: {
    nick: string; phone: string; ct: string; contact: string; dorm: string; spot: string;
    lat: number; lng: number; slot: number; status: string; slip: number; cups: Snap[]; note?: string;
  }[] = [
    { nick: "น้องมิ้น", phone: "0891112233", ct: "IG", contact: "@mint.mint", dorm: "หอพักตัวอย่าง A", spot: "ล็อบบี้ ชั้น 1", lat: 13.7571, lng: 100.5032, slot: offsets[0], status: "making", slip: 1,
      cups: [cup(M, ["สตรอว์เบอร์รี่", "สตรอว์เบอร์รี่", "บลูเบอร์รี่"], "บิสคอฟ", "กราโนล่าน้ำผึ้ง"), cup(S, ["กล้วย", "กีวี่", "ส้ม"], "กราโนล่าน้ำผึ้ง")] },
    { nick: "พี่โอม", phone: "0862223344", ct: "Line", contact: "om_88", dorm: "หอพักตัวอย่าง B", spot: "ห้อง 305", lat: 13.7548, lng: 100.4995, slot: offsets[0], status: "queued", slip: 1,
      cups: [cup(S, ["องุ่นไชมัสเคส", "องุ่นไชมัสเคส", "แอปเปิ้ล"], "บิสคอฟ")], note: "ไม่เอากล้วยนะคะ" },
    { nick: "แพรวา", phone: "0813334455", ct: "IG", contact: "@praewa.p", dorm: "หอพักตัวอย่าง C", spot: "หน้าหอ (ป้อมยาม)", lat: 13.7589, lng: 100.5011, slot: offsets[1], status: "slip_review", slip: 1,
      cups: [cup(M, ["บลูเบอร์รี่", "สตรอว์เบอร์รี่", "กีวี่"], "บิสคอฟ"), cup(M, ["ส้ม", "แอปเปิ้ล", "กล้วย"], "กราโนล่าน้ำผึ้ง", "บิสคอฟ")] },
    { nick: "ต้นกล้า", phone: "0874445566", ct: "Line", contact: "tonkla.k", dorm: "หอพักตัวอย่าง A", spot: "ห้อง 712", lat: 13.7571, lng: 100.5032, slot: offsets[1], status: "awaiting_payment", slip: 0,
      cups: [cup(S, ["กล้วย", "กีวี่", "ส้ม"], "บิสคอฟ", undefined, 2)] },
    { nick: "ใบเฟิร์น", phone: "0845556677", ct: "IG", contact: "@baifern", dorm: "หอพักตัวอย่าง B", spot: "ล็อบบี้", lat: 13.7548, lng: 100.4995, slot: offsets[2], status: "queued", slip: 1,
      cups: [cup(M, ["สตรอว์เบอร์รี่", "บลูเบอร์รี่", "องุ่นไชมัสเคส"], "กราโนล่าน้ำผึ้ง")] },
  ];

  const ins = d.prepare(
    `INSERT INTO orders(code,nickname,contact_type,contact,phone,dorm,spot,lat,lng,note,slot_id,items,total,status,has_slip,is_demo,created_at,updated_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?)`
  );
  const nowIso = new Date().toISOString();
  demo.forEach((o, i) => {
    const total = o.cups.reduce((s, c) => s + c.unit * c.qty, 0);
    ins.run(
      `DEMO${i + 1}`, o.nick, o.ct, o.contact, o.phone, o.dorm, o.spot, o.lat, o.lng, o.note ?? null,
      slotIdAt(o.slot), JSON.stringify(o.cups), total, o.status, o.slip,
      new Date(now - (30 - i * 4) * 60000).toISOString(), nowIso
    );
  });
}

export function newOrderCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  const bytes = crypto.randomBytes(5);
  for (let i = 0; i < 5; i++) s += alphabet[bytes[i] % alphabet.length];
  return `YG${s}`;
}
