"use client";

import generatePayload from "promptpay-qr";
import QRCode from "qrcode";
import {
  addDays,
  bkk,
  cupCount,
  haversineKm,
  slotMs,
  STATUS_LABEL,
  type CupInput,
  type CupSnap,
  type Dorm,
  type Item,
  type ItemKind,
  type OrderRow,
  type OrderStatus,
} from "./shared";

// Optional Supabase REST config (set via GitHub Repository Variables for multi-device sync on GitHub Pages)
const SB_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
const SB_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const HAS_SUPABASE = !!(SB_URL && SB_KEY);

const LS_KEY = "yg_static_db_v1";
const ADMIN_AUTH_KEY = "yg_static_admin_v1";
const ADMIN_DEFAULT_KEY = "yg_static_default_pin_v1";
const ADMIN_PIN_KEY = "yg_static_pin_v1";

type SlotRec = { id: number; date: string; time: string; open: number; is_demo: number };
type StoreData = {
  items: Item[];
  settings: Record<string, string>;
  slots: SlotRec[];
  orders: OrderRow[];
  slips: Record<string, string>;
  nextId: number;
};

async function browserPromptPayQr(id: string, amount: number): Promise<string> {
  const payload = generatePayload(id.replace(/[^0-9]/g, ""), { amount: Number(amount.toFixed(2)) });
  return QRCode.toDataURL(payload, {
    margin: 1,
    width: 520,
    errorCorrectionLevel: "M",
    color: { dark: "#1c3d6e", light: "#ffffff" },
  });
}

function demoSlipSvg(o: Pick<OrderRow, "code" | "nickname" | "total">): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="540" viewBox="0 0 420 540">
    <rect width="420" height="540" rx="24" fill="#FFFDF9"/>
    <rect x="16" y="16" width="388" height="508" rx="18" fill="none" stroke="#E8DBC5" stroke-width="2" stroke-dasharray="8 6"/>
    <circle cx="210" cy="110" r="36" fill="#456F52"/>
    <path d="M194 110l11 11 22-24" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="210" y="178" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="bold" fill="#3A2214">โอนเงินสำเร็จ (ตัวอย่าง)</text>
    <text x="210" y="206" text-anchor="middle" font-family="sans-serif" font-size="14" fill="#8C6F5B">Demo PromptPay Transfer Slip</text>
    <line x1="48" y1="238" x2="372" y2="238" stroke="#E8DBC5" stroke-width="1.5"/>
    <text x="56" y="276" font-family="sans-serif" font-size="14" fill="#8C6F5B">ผู้รับเงิน</text>
    <text x="364" y="276" text-anchor="end" font-family="sans-serif" font-size="15" font-weight="bold" fill="#3A2214">yogreek._yogurt</text>
    <text x="56" y="314" font-family="sans-serif" font-size="14" fill="#8C6F5B">เลขออเดอร์</text>
    <text x="364" y="314" text-anchor="end" font-family="sans-serif" font-size="15" font-weight="bold" fill="#C45D32">${o.code}</text>
    <text x="56" y="352" font-family="sans-serif" font-size="14" fill="#8C6F5B">ผู้โอน</text>
    <text x="364" y="352" text-anchor="end" font-family="sans-serif" font-size="15" font-weight="bold" fill="#3A2214">${o.nickname.replace(/[<>&"]/g, "")}</text>
    <line x1="48" y1="384" x2="372" y2="384" stroke="#E8DBC5" stroke-width="1.5"/>
    <text x="210" y="424" text-anchor="middle" font-family="sans-serif" font-size="14" fill="#8C6F5B">จำนวนเงิน</text>
    <text x="210" y="470" text-anchor="middle" font-family="sans-serif" font-size="40" font-weight="bold" fill="#C45D32">${o.total}.00 ฿</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function createSeed(): StoreData {
  const items: Item[] = [
    { id: 1, kind: "size", name: "Size S", emoji: "🥣", price: 59, available: 1, sort: 1, image: "/images/size-s-base.jpg", pick_from: null, grams: 40, note: "กรีกโยเกิร์ต 40 กรัม" },
    { id: 2, kind: "size", name: "Size M", emoji: "🥣", price: 79, available: 1, sort: 2, image: "/images/size-m-base.jpg", pick_from: null, grams: 70, note: "กรีกโยเกิร์ต 70 กรัม" },
    { id: 3, kind: "fruit", name: "บลูเบอร์รี่", emoji: "🫐", price: 0, available: 1, sort: 1, image: null, pick_from: null, grams: null, note: null },
    { id: 4, kind: "fruit", name: "สตรอว์เบอร์รี่", emoji: "🍓", price: 0, available: 1, sort: 2, image: null, pick_from: null, grams: null, note: null },
    { id: 5, kind: "fruit", name: "องุ่นไชมัสเคส", emoji: "🍇", price: 0, available: 1, sort: 3, image: null, pick_from: null, grams: null, note: null },
    { id: 6, kind: "fruit", name: "กล้วย", emoji: "🍌", price: 0, available: 1, sort: 4, image: null, pick_from: null, grams: null, note: null },
    { id: 7, kind: "fruit", name: "กีวี่", emoji: "🥝", price: 0, available: 1, sort: 5, image: null, pick_from: null, grams: null, note: null },
    { id: 8, kind: "fruit", name: "แอปเปิ้ล", emoji: "🍎", price: 0, available: 1, sort: 6, image: null, pick_from: null, grams: null, note: null },
    { id: 9, kind: "fruit", name: "ส้ม", emoji: "🍊", price: 0, available: 1, sort: 7, image: null, pick_from: null, grams: null, note: null },
    { id: 10, kind: "granola", name: "บิสคอฟ", emoji: "🍪", price: 0, available: 1, sort: 1, image: "/images/granola-biscoff.jpg", pick_from: null, grams: null, note: null },
    { id: 11, kind: "granola", name: "กราโนล่าน้ำผึ้ง", emoji: "🍯", price: 0, available: 1, sort: 2, image: "/images/granola-honey.jpg", pick_from: null, grams: null, note: null },
    { id: 12, kind: "addon", name: "เพิ่มกราโนล่า", emoji: "➕", price: 10, available: 1, sort: 1, image: null, pick_from: "granola", grams: null, note: "เลือกชนิดกราโนล่าที่อยากเพิ่ม" },
  ];

  const settings: Record<string, string> = {
    shop_name: "กรีกโยเกิร์ต",
    shop_handle: "@yogreek._yogurt",
    shop_tagline: "โฮมเมดเนื้อแน่น ทำสดใหม่ทุกวัน",
    announcement: "ส่งฟรีทุกหอ · แถมน้ำผึ้ง 1 กระปุก (15 กรัม) ทุกออเดอร์",
    shop_open: "1",
    closed_message: "ร้านพักผ่อนชั่วคราวนะคะ กลับมาเปิดรับออเดอร์เร็วๆ นี้",
    promptpay_id: "0812345678",
    promptpay_name: "yogreek._yogurt",
    admin_pin: "1234",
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

  const now = Date.now();
  const offsets = [35, 120, 240];
  const slots: SlotRec[] = [];
  let sid = 1;
  const addSlot = (date: string, time: string, is_demo: number) => {
    if (!slots.some((s) => s.date === date && s.time === time)) {
      slots.push({ id: sid++, date, time, open: 1, is_demo });
    }
  };
  for (const off of offsets) {
    const t = new Date(Math.ceil((now + off * 60000) / 300000) * 300000);
    const b = bkk(t);
    addSlot(b.date, b.time, 1);
  }
  const today = bkk().date;
  for (const dd of [addDays(today, 1), addDays(today, 2)]) {
    for (const t of ["11:30", "15:00", "18:00"]) addSlot(dd, t, 1);
  }

  const slotAt = (off: number) => {
    const t = new Date(Math.ceil((now + off * 60000) / 300000) * 300000);
    const b = bkk(t);
    return slots.find((s) => s.date === b.date && s.time === b.time)!;
  };
  const cup = (sizeName: string, grams: number, unitBase: number, fruits: string[], granola: string, extra?: string, qty = 1): CupSnap => {
    const addons = extra ? [{ name: "เพิ่มกราโนล่า", price: 10, pick: extra }] : [];
    return { size: sizeName, grams, fruits, granola, addons, qty, unit: unitBase + (extra ? 10 : 0) };
  };
  const nowIso = new Date().toISOString();
  const demoSrc: { nick: string; phone: string; ct: string; contact: string; dorm: string; spot: string; lat: number; lng: number; off: number; status: OrderStatus; slip: number; cups: CupSnap[]; note?: string }[] = [
    { nick: "น้องมิ้น", phone: "0891112233", ct: "IG", contact: "@mint.mint", dorm: "หอพักตัวอย่าง A", spot: "ล็อบบี้ ชั้น 1", lat: 13.7571, lng: 100.5032, off: offsets[0], status: "making", slip: 1,
      cups: [cup("Size M", 70, 79, ["สตรอว์เบอร์รี่", "สตรอว์เบอร์รี่", "บลูเบอร์รี่"], "บิสคอฟ", "กราโนล่าน้ำผึ้ง"), cup("Size S", 40, 59, ["กล้วย", "กีวี่", "ส้ม"], "กราโนล่าน้ำผึ้ง")] },
    { nick: "พี่โอม", phone: "0862223344", ct: "Line", contact: "om_88", dorm: "หอพักตัวอย่าง B", spot: "ห้อง 305", lat: 13.7548, lng: 100.4995, off: offsets[0], status: "queued", slip: 1,
      cups: [cup("Size S", 40, 59, ["องุ่นไชมัสเคส", "องุ่นไชมัสเคส", "แอปเปิ้ล"], "บิสคอฟ")], note: "ไม่เอากล้วยนะคะ" },
    { nick: "แพรวา", phone: "0813334455", ct: "IG", contact: "@praewa.p", dorm: "หอพักตัวอย่าง C", spot: "หน้าหอ (ป้อมยาม)", lat: 13.7589, lng: 100.5011, off: offsets[1], status: "slip_review", slip: 1,
      cups: [cup("Size M", 70, 79, ["บลูเบอร์รี่", "สตรอว์เบอร์รี่", "กีวี่"], "บิสคอฟ"), cup("Size M", 70, 79, ["ส้ม", "แอปเปิ้ล", "กล้วย"], "กราโนล่าน้ำผึ้ง", "บิสคอฟ")] },
    { nick: "ต้นกล้า", phone: "0874445566", ct: "Line", contact: "tonkla.k", dorm: "หอพักตัวอย่าง A", spot: "ห้อง 712", lat: 13.7571, lng: 100.5032, off: offsets[1], status: "awaiting_payment", slip: 0,
      cups: [cup("Size S", 40, 59, ["กล้วย", "กีวี่", "ส้ม"], "บิสคอฟ", undefined, 2)] },
    { nick: "ใบเฟิร์น", phone: "0845556677", ct: "IG", contact: "@baifern", dorm: "หอพักตัวอย่าง B", spot: "ล็อบบี้", lat: 13.7548, lng: 100.4995, off: offsets[2], status: "queued", slip: 1,
      cups: [cup("Size M", 70, 79, ["สตรอว์เบอร์รี่", "บลูเบอร์รี่", "องุ่นไชมัสเคส"], "กราโนล่าน้ำผึ้ง")] },
  ];
  const orders: OrderRow[] = demoSrc.map((o, i) => {
    const sl = slotAt(o.off);
    return {
      id: i + 1,
      code: `DEMO${i + 1}`,
      nickname: o.nick,
      contact_type: o.ct,
      contact: o.contact,
      phone: o.phone,
      dorm: o.dorm,
      spot: o.spot,
      lat: o.lat,
      lng: o.lng,
      note: o.note ?? null,
      admin_note: null,
      slot_id: sl.id,
      slot_date: sl.date,
      slot_time: sl.time,
      items: o.cups,
      total: o.cups.reduce((s, c) => s + c.unit * c.qty, 0),
      status: o.status,
      has_slip: o.slip,
      is_demo: 1,
      created_at: new Date(now - (30 - i * 4) * 60000).toISOString(),
      updated_at: nowIso,
    };
  });

  return { items, settings, slots, orders, slips: {}, nextId: 100 };
}

function readLS(): StoreData {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoreData;
      if (parsed.settings?.announcement?.includes("🛵")) {
        parsed.settings.announcement = parsed.settings.announcement.replace(/\s*🛵\s*/g, " · ");
        localStorage.setItem(LS_KEY, JSON.stringify(parsed));
      }
      if (parsed.settings?.shop_tagline === "โฮมเมด by yogreek._yo") {
        parsed.settings.shop_tagline = "โฮมเมดเนื้อแน่น ทำสดใหม่ทุกวัน";
        localStorage.setItem(LS_KEY, JSON.stringify(parsed));
      }
      return parsed;
    }
  } catch { /* ignore */ }
  const seed = createSeed();
  localStorage.setItem(LS_KEY, JSON.stringify(seed));
  return seed;
}

function writeLS(d: StoreData) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(d));
  } catch {
    // Prune slips from already-completed orders if browser storage quota is tight
    const completed = new Set(d.orders.filter((o) => o.status === "delivered" || o.status === "cancelled").map((o) => o.code));
    for (const c of completed) delete d.slips[c];
    localStorage.setItem(LS_KEY, JSON.stringify(d));
  }
}

// ---------- Supabase helpers (used only when HAS_SUPABASE) ----------
const ORDER_LIST_COLS =
  "id,code,nickname,contact_type,contact,phone,dorm,spot,lat,lng,note,admin_note,slot_id,slot_date,slot_time,items,total,status,has_slip,is_demo,created_at,updated_at";

async function sb<T = unknown>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${SB_URL}/rest/v1${path}`, {
    ...init,
    headers: {
      apikey: SB_KEY,
      Authorization: `Bearer ${SB_KEY}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(txt || `Supabase ${res.status}`);
  }
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

async function sbSettingsMap(): Promise<Record<string, string>> {
  const rows = await sb<{ key: string; value: string }[]>("/settings?select=key,value");
  const m: Record<string, string> = {};
  for (const r of rows) m[r.key] = r.value;
  return m;
}

function genCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "YG";
  for (let i = 0; i < 5; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

// ---------- Public & Admin static dispatcher ----------
export async function staticRequest(
  path: string,
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" = "GET",
  body?: unknown
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  try {
    const b = (body ?? {}) as Record<string, unknown>;
    const [pathname, qs] = path.split("?");
    const params = new URLSearchParams(qs ?? "");

    // /api/menu
    if (pathname === "/api/menu" && method === "GET") {
      const now = bkk();
      const from = now.date;
      const to = addDays(from, 6);
      const nowMs = Date.now();
      let settings: Record<string, string>;
      let items: Item[];
      let slots: SlotRec[];
      if (HAS_SUPABASE) {
        [settings, items, slots] = await Promise.all([
          sbSettingsMap(),
          sb<Item[]>("/items?select=*&order=kind,sort,id"),
          sb<SlotRec[]>(`/slots?select=id,date,time,open,is_demo&date=gte.${from}&date=lte.${to}&order=date,time`),
        ]);
      } else {
        const st = readLS();
        settings = st.settings;
        items = st.items;
        slots = st.slots.filter((s) => s.date >= from && s.date <= to).sort((a, z) => (a.date + a.time).localeCompare(z.date + z.time));
      }
      const dates: { date: string; slots: { id: number; time: string; open: boolean }[] }[] = [];
      for (let i = 0; i < 7; i++) {
        const date = addDays(from, i);
        dates.push({
          date,
          slots: slots
            .filter((x) => x.date === date)
            .map((x) => ({ id: x.id, time: x.time, open: !!x.open && slotMs(x.date, x.time) > nowMs })),
        });
      }
      let dorms: Dorm[] = [];
      try { dorms = JSON.parse(settings.dorms || "[]"); } catch { dorms = []; }
      return {
        ok: true,
        status: 200,
        data: {
          settings: {
            shop_name: settings.shop_name,
            shop_handle: settings.shop_handle,
            shop_tagline: settings.shop_tagline,
            announcement: settings.announcement,
            shop_open: settings.shop_open === "1",
            closed_message: settings.closed_message,
            promptpay_name: settings.promptpay_name,
            lat: Number(settings.lat),
            lng: Number(settings.lng),
            radius_km: Number(settings.radius_km),
            dorms,
            fruits_per_cup: Number(settings.fruits_per_cup) || 3,
            google_maps_key: settings.google_maps_key ?? "",
          },
          items,
          dates,
          today: now.date,
          now: nowMs,
        },
      };
    }

    // GET /api/orders?phone=...
    if (pathname === "/api/orders" && method === "GET") {
      const phone = String(params.get("phone") ?? "").trim().replace(/[\s-]/g, "");
      if (!/^0\d{8,9}$/.test(phone)) return fail(400, "กรุณากรอกเบอร์โทร 9-10 หลักให้ถูกต้อง");
      const rows = HAS_SUPABASE
        ? await sb<OrderRow[]>(`/orders?select=code,slot_date,slot_time,total,status,items&phone=eq.${encodeURIComponent(phone)}&is_demo=eq.0&order=created_at.desc&limit=10`)
        : readLS().orders.filter((o) => o.phone === phone && !o.is_demo).sort((a, z) => z.created_at.localeCompare(a.created_at)).slice(0, 10);
      return {
        ok: true,
        status: 200,
        data: {
          orders: rows.map((o) => ({
            code: o.code,
            slot_date: o.slot_date,
            slot_time: o.slot_time,
            total: o.total,
            status: o.status,
            cups: cupCount(o.items),
          })),
        },
      };
    }

    // POST /api/orders
    if (pathname === "/api/orders" && method === "POST") {
      const slotId = Number(b.slotId);
      const st = HAS_SUPABASE ? null : readLS();
      let settings: Record<string, string>;
      let slot: SlotRec | undefined;
      let items: Item[];
      if (HAS_SUPABASE) {
        let slotsArr: SlotRec[];
        [settings, slotsArr, items] = await Promise.all([
          sbSettingsMap(),
          sb<SlotRec[]>(`/slots?select=id,date,time,open,is_demo&id=eq.${slotId}`),
          sb<Item[]>("/items?select=*"),
        ]);
        slot = slotsArr[0];
      } else {
        settings = st!.settings;
        slot = st!.slots.find((s) => s.id === slotId);
        items = st!.items;
      }
      if (settings.shop_open !== "1") return fail(400, settings.closed_message || "ร้านปิดรับออเดอร์ชั่วคราว");

      if (!slot || !slot.open) return fail(400, "รอบส่งนี้ปิดรับแล้ว กรุณาเลือกรอบใหม่");
      if (slotMs(slot.date, slot.time) <= Date.now()) return fail(400, "รอบส่งนี้เลยเวลาแล้ว กรุณาเลือกรอบใหม่");

      const nickname = String(b.nickname ?? "").trim().slice(0, 40);
      const phone = String(b.phone ?? "").trim().replace(/[\s-]/g, "");
      const dorm = String(b.dorm ?? "").trim().slice(0, 80);
      const spot = String(b.spot ?? "").trim().slice(0, 80);
      const lat = Number(b.lat);
      const lng = Number(b.lng);
      if (!nickname) return fail(400, "กรุณากรอกชื่อเล่น");
      if (!/^0\d{8,9}$/.test(phone)) return fail(400, "เบอร์โทรไม่ถูกต้อง (เช่น 0812345678)");
      if (!dorm) return fail(400, "กรุณาระบุชื่อหอพัก/สถานที่");
      if (!spot) return fail(400, "กรุณาระบุจุดนัดรับ/เลขห้อง");
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0))
        return fail(400, "กรุณาปักหมุดที่อยู่จัดส่งบนแผนที่");
      const radius = Number(settings.radius_km);
      if (radius > 0) {
        const d = haversineKm({ lat: Number(settings.lat), lng: Number(settings.lng) }, { lat, lng });
        if (d > radius) return fail(400, `ตำแหน่งอยู่นอกพื้นที่จัดส่ง (ห่างร้าน ${d.toFixed(1)} กม. / ส่งได้ ${radius} กม.)`);
      }

      const byId = new Map(items.map((i) => [i.id, i]));
      const cups = b.cups as CupInput[];
      const need = Number(settings.fruits_per_cup) || 3;
      if (!Array.isArray(cups) || cups.length === 0) return fail(400, "ตะกร้าว่างเปล่า");
      const snaps: CupSnap[] = [];
      let total = 0;
      for (const c of cups) {
        const size = byId.get(Number(c.sizeId));
        if (!size || size.kind !== "size" || !size.available) return fail(400, "ไซส์ที่เลือกไม่พร้อมขาย");
        const qty = Math.floor(Number(c.qty));
        if (!(qty >= 1 && qty <= 20)) return fail(400, "จำนวนถ้วยไม่ถูกต้อง");
        if (!Array.isArray(c.fruits) || c.fruits.length !== need) return fail(400, `ต้องเลือกผลไม้ให้ครบ ${need} อย่าง`);
        const fNames = c.fruits.map((fid) => {
          const f = byId.get(Number(fid));
          if (!f || f.kind !== "fruit" || !f.available) throw new Error(`${f?.name ?? "ผลไม้"} หมดชั่วคราว`);
          return f.name;
        });
        const g = byId.get(Number(c.granolaId));
        if (!g || g.kind !== "granola" || !g.available) return fail(400, "กรุณาเลือกกราโนล่า");
        const addons: CupSnap["addons"] = [];
        for (const a of c.addons ?? []) {
          const ad = byId.get(Number(a.id));
          if (!ad || ad.kind !== "addon" || !ad.available) return fail(400, "Add-on ไม่พร้อมขาย");
          let pick: string | undefined;
          if (ad.pick_from) {
            const p = byId.get(Number(a.pick));
            if (!p || p.kind !== ad.pick_from || !p.available) return fail(400, `กรุณาเลือกชนิดสำหรับ ${ad.name}`);
            pick = p.name;
          }
          addons.push({ name: ad.name, price: ad.price, pick });
        }
        const unit = size.price + addons.reduce((s, a) => s + a.price, 0);
        total += unit * qty;
        snaps.push({ size: size.name, grams: size.grams, fruits: fNames, granola: g.name, addons, qty, unit });
      }

      const code = genCode();
      const nowIso = new Date().toISOString();
      const contactType = ["IG", "Line"].includes(String(b.contactType)) ? String(b.contactType) : null;
      const orderRec: Omit<OrderRow, "id"> = {
        code,
        nickname,
        contact_type: contactType,
        contact: String(b.contact ?? "").trim().slice(0, 60) || null,
        phone,
        dorm,
        spot,
        lat,
        lng,
        note: String(b.note ?? "").trim().slice(0, 300) || null,
        admin_note: null,
        slot_id: slot.id,
        slot_date: slot.date,
        slot_time: slot.time,
        items: snaps,
        total,
        status: "awaiting_payment",
        has_slip: 0,
        is_demo: 0,
        created_at: nowIso,
        updated_at: nowIso,
      };
      if (HAS_SUPABASE) {
        await sb("/orders", { method: "POST", body: JSON.stringify(orderRec) });
      } else {
        st!.orders.push({ ...orderRec, id: st!.nextId++ });
        writeLS(st!);
      }
      return { ok: true, status: 200, data: { code, total } };
    }

    // GET /api/orders/:code
    const orderMatch = /^\/api\/orders\/([^/]+)$/.exec(pathname);
    if (orderMatch && method === "GET") {
      const code = orderMatch[1].toUpperCase();
      const st = HAS_SUPABASE ? null : readLS();
      let settings: Record<string, string>;
      let o: OrderRow | undefined;
      if (HAS_SUPABASE) {
        let rows: OrderRow[];
        [settings, rows] = await Promise.all([
          sbSettingsMap(),
          sb<OrderRow[]>(`/orders?select=${ORDER_LIST_COLS}&code=eq.${encodeURIComponent(code)}`),
        ]);
        o = rows[0];
      } else {
        settings = st!.settings;
        o = st!.orders.find((x) => x.code === code);
      }
      if (!o) return fail(404, "ไม่พบออเดอร์");
      let qr: string | null = null;
      if (o.status === "awaiting_payment" || o.status === "slip_review") {
        qr = await browserPromptPayQr(settings.promptpay_id, o.total);
      }
      const { admin_note: _a, ...safe } = o;
      void _a;
      return {
        ok: true,
        status: 200,
        data: {
          order: safe,
          qr,
          promptpay_name: settings.promptpay_name,
          promptpay_id_masked: settings.promptpay_id.replace(/(\d{3})\d+(\d{3})$/, "$1-xxx-$2"),
          shop_handle: settings.shop_handle,
          now: Date.now(),
        },
      };
    }

    // POST /api/orders/:code/slip
    const slipUp = /^\/api\/orders\/([^/]+)\/slip$/.exec(pathname);
    if (slipUp && method === "POST") {
      const code = slipUp[1].toUpperCase();
      const image = String(b.image ?? "");
      if (!/^data:image\/(jpeg|png|webp);base64,/.test(image)) return fail(400, "ไฟล์รูปไม่ถูกต้อง");
      if (image.length > 5_500_000) return fail(400, "รูปใหญ่เกินไป (สูงสุด 4MB)");
      if (HAS_SUPABASE) {
        await sb("/rpc/submit_order_slip", { method: "POST", body: JSON.stringify({ p_code: code, p_slip: image }) });
      } else {
        const st = readLS();
        const o = st.orders.find((x) => x.code === code);
        if (!o) return fail(404, "ไม่พบออเดอร์");
        if (!["awaiting_payment", "slip_review"].includes(o.status))
          return fail(400, "ออเดอร์นี้ไม่รับสลิปแล้ว");
        o.has_slip = 1;
        o.status = "slip_review";
        o.updated_at = new Date().toISOString();
        st.slips[code] = image;
        writeLS(st);
      }
      return { ok: true, status: 200, data: { ok: true } };
    }

    // Admin session
    if (pathname === "/api/admin/session") {
      if (method === "GET") {
        let authed = sessionStorage.getItem(ADMIN_AUTH_KEY) === "1";
        let defaultPin = false;
        if (authed && HAS_SUPABASE) {
          const savedPin = sessionStorage.getItem(ADMIN_PIN_KEY) ?? "";
          if (!savedPin) {
            authed = false;
            sessionStorage.removeItem(ADMIN_AUTH_KEY);
          } else {
            defaultPin = sessionStorage.getItem(ADMIN_DEFAULT_KEY) === "1";
          }
        } else if (authed) {
          defaultPin = readLS().settings.admin_pin === "1234";
        }
        return { ok: true, status: 200, data: { authed, defaultPin } };
      }
      if (method === "POST") {
        const pin = String(b.pin ?? "");
        if (HAS_SUPABASE) {
          const res = await sb<{ ok: boolean; is_default: boolean }>("/rpc/verify_admin_pin", {
            method: "POST",
            body: JSON.stringify({ input_pin: pin }),
          });
          if (!res?.ok) return fail(401, "รหัสผ่านไม่ถูกต้อง");
          sessionStorage.setItem(ADMIN_AUTH_KEY, "1");
          sessionStorage.setItem(ADMIN_PIN_KEY, pin);
          sessionStorage.setItem(ADMIN_DEFAULT_KEY, res.is_default ? "1" : "0");
          return { ok: true, status: 200, data: { ok: true } };
        }
        if (pin !== readLS().settings.admin_pin) return fail(401, "รหัสผ่านไม่ถูกต้อง");
        sessionStorage.setItem(ADMIN_AUTH_KEY, "1");
        return { ok: true, status: 200, data: { ok: true } };
      }
      if (method === "DELETE") {
        sessionStorage.removeItem(ADMIN_AUTH_KEY);
        sessionStorage.removeItem(ADMIN_DEFAULT_KEY);
        sessionStorage.removeItem(ADMIN_PIN_KEY);
        return { ok: true, status: 200, data: { ok: true } };
      }
    }

    // Require admin below
    if (sessionStorage.getItem(ADMIN_AUTH_KEY) !== "1") return fail(401, "unauthorized");
    const adminPin = sessionStorage.getItem(ADMIN_PIN_KEY) ?? "";
    if (HAS_SUPABASE && !adminPin) {
      sessionStorage.removeItem(ADMIN_AUTH_KEY);
      return fail(401, "unauthorized");
    }

    // Admin orders
    if (pathname === "/api/admin/orders" && method === "GET") {
      const scope = params.get("scope") ?? "active";
      const st = HAS_SUPABASE ? null : readLS();
      let settings: Record<string, string>;
      let orders: OrderRow[];
      if (HAS_SUPABASE) {
        const statuses = scope === "active"
          ? "in.(awaiting_payment,slip_review,queued,making,ready)"
          : "in.(delivered,cancelled)";
        [settings, orders] = await Promise.all([
          sbSettingsMap(),
          sb<OrderRow[]>(`/orders?select=${ORDER_LIST_COLS}&status=${statuses}&order=slot_date,slot_time,created_at`),
        ]);
      } else {
        settings = st!.settings;
        orders = scope === "active"
          ? st!.orders.filter((o) => ["awaiting_payment", "slip_review", "queued", "making", "ready"].includes(o.status))
          : st!.orders.filter((o) => ["delivered", "cancelled"].includes(o.status));
        orders.sort((a, z) => (a.slot_date + a.slot_time + a.created_at).localeCompare(z.slot_date + z.slot_time + z.created_at));
      }
      return {
        ok: true,
        status: 200,
        data: {
          orders,
          now: Date.now(),
          shopOpen: settings.shop_open === "1",
          shop: { lat: Number(settings.lat) || 13.7563, lng: Number(settings.lng) || 100.5018 },
        },
      };
    }

    const adminOrd = /^\/api\/admin\/orders\/([^/]+)$/.exec(pathname);
    if (adminOrd && method === "PATCH") {
      const code = adminOrd[1].toUpperCase();
      const status = b.status as OrderStatus | undefined;
      if (status && !(status in STATUS_LABEL)) return fail(400, "bad status");
      if (HAS_SUPABASE && status) {
        await sb("/rpc/admin_set_order_status", {
          method: "POST",
          body: JSON.stringify({ p_pin: adminPin, p_code: code, p_status: status }),
        });
      } else {
        const st = readLS();
        const o = st.orders.find((x) => x.code === code);
        if (o && status) { o.status = status; o.updated_at = new Date().toISOString(); writeLS(st); }
      }
      return { ok: true, status: 200, data: { ok: true } };
    }

    // Items
    if (pathname === "/api/admin/items") {
      if (method === "GET") {
        const items = HAS_SUPABASE ? await sb<Item[]>("/items?select=*&order=kind,sort,id") : readLS().items;
        return { ok: true, status: 200, data: { items } };
      }
      if (method === "POST") {
        const newItem = {
          kind: b.kind as ItemKind,
          name: String(b.name ?? "").trim().slice(0, 60),
          emoji: String(b.emoji ?? "").slice(0, 8),
          price: Math.max(0, Math.floor(Number(b.price) || 0)),
          available: 1,
          sort: 99,
          image: (b.image as string) ?? null,
          pick_from: (b.pick_from as string) ?? null,
          grams: (b.grams as number) ?? null,
          note: (b.note as string) ?? null,
        };
        if (HAS_SUPABASE) {
          await sb("/rpc/admin_save_item", {
            method: "POST",
            body: JSON.stringify({
              p_pin: adminPin, p_id: null, p_kind: newItem.kind, p_name: newItem.name, p_emoji: newItem.emoji,
              p_price: newItem.price, p_available: 1, p_pick_from: newItem.pick_from, p_grams: newItem.grams, p_note: newItem.note,
            }),
          });
        } else {
          const st = readLS();
          st.items.push({ ...newItem, id: st.nextId++ });
          writeLS(st);
        }
        return { ok: true, status: 200, data: { ok: true } };
      }
      if (method === "PUT") {
        const id = Number(b.id);
        const patch: Partial<Item> = {};
        if (b.name !== undefined) patch.name = String(b.name).trim().slice(0, 60);
        if (b.emoji !== undefined) patch.emoji = String(b.emoji);
        if (b.price !== undefined) patch.price = Math.max(0, Math.floor(Number(b.price) || 0));
        if (b.available !== undefined) patch.available = b.available ? 1 : 0;
        if (HAS_SUPABASE) {
          await sb("/rpc/admin_save_item", {
            method: "POST",
            body: JSON.stringify({
              p_pin: adminPin, p_id: id, p_kind: null, p_name: patch.name ?? null, p_emoji: patch.emoji ?? null,
              p_price: patch.price ?? null, p_available: patch.available ?? null, p_pick_from: null, p_grams: null, p_note: null,
            }),
          });
        } else {
          const st = readLS();
          const cur = st.items.find((x) => x.id === id);
          if (cur) { Object.assign(cur, patch); writeLS(st); }
        }
        return { ok: true, status: 200, data: { ok: true } };
      }
      if (method === "DELETE") {
        const id = Number(params.get("id"));
        if (HAS_SUPABASE) await sb("/rpc/admin_delete_item", { method: "POST", body: JSON.stringify({ p_pin: adminPin, p_id: id }) });
        else { const st = readLS(); st.items = st.items.filter((x) => x.id !== id); writeLS(st); }
        return { ok: true, status: 200, data: { ok: true } };
      }
    }

    // Slots
    if (pathname === "/api/admin/slots") {
      const from = addDays(bkk().date, -1);
      if (method === "GET") {
        if (HAS_SUPABASE) {
          const [slots, orders] = await Promise.all([
            sb<SlotRec[]>(`/slots?select=id,date,time,open,is_demo&date=gte.${from}&order=date,time`),
            sb<{ slot_id: number; status: string }[]>(`/orders?select=slot_id,status&status=neq.cancelled`),
          ]);
          return {
            ok: true,
            status: 200,
            data: {
              slots: slots.map((s) => ({ ...s, orders: orders.filter((o) => o.slot_id === s.id).length })),
              today: bkk().date,
            },
          };
        }
        const st = readLS();
        const slots = st.slots
          .filter((s) => s.date >= from)
          .sort((a, z) => (a.date + a.time).localeCompare(z.date + z.time))
          .map((s) => ({ ...s, orders: st.orders.filter((o) => o.slot_id === s.id && o.status !== "cancelled").length }));
        return { ok: true, status: 200, data: { slots, today: bkk().date } };
      }
      if (method === "POST") {
        if (HAS_SUPABASE) {
          if (b.copyFrom && b.copyTo) {
            const src = await sb<{ time: string }[]>(`/slots?date=eq.${b.copyFrom}&select=time`);
            const times = src.map((r) => r.time);
            if (times.length) {
              await sb("/rpc/admin_add_slots", { method: "POST", body: JSON.stringify({ p_pin: adminPin, p_date: b.copyTo, p_times: times }) });
            }
            return { ok: true, status: 200, data: { ok: true, copied: times.length } };
          }
          const times = (b.times as string[]) ?? (b.time ? [String(b.time)] : []);
          if (times.length) {
            await sb("/rpc/admin_add_slots", { method: "POST", body: JSON.stringify({ p_pin: adminPin, p_date: b.date, p_times: times }) });
          }
          return { ok: true, status: 200, data: { ok: true } };
        }
        const st = readLS();
        if (b.copyFrom && b.copyTo) {
          const src = st.slots.filter((s) => s.date === b.copyFrom);
          for (const r of src) if (!st.slots.some((x) => x.date === b.copyTo && x.time === r.time)) st.slots.push({ id: st.nextId++, date: String(b.copyTo), time: r.time, open: 1, is_demo: 0 });
          writeLS(st);
          return { ok: true, status: 200, data: { ok: true, copied: src.length } };
        }
        const times = (b.times as string[]) ?? (b.time ? [String(b.time)] : []);
        for (const t of times) if (!st.slots.some((x) => x.date === b.date && x.time === t)) st.slots.push({ id: st.nextId++, date: String(b.date), time: t, open: 1, is_demo: 0 });
        writeLS(st);
        return { ok: true, status: 200, data: { ok: true } };
      }
      if (method === "PUT") {
        const id = Number(b.id);
        if (HAS_SUPABASE) await sb("/rpc/admin_toggle_slot", { method: "POST", body: JSON.stringify({ p_pin: adminPin, p_id: id, p_open: b.open ? 1 : 0 }) });
        else { const st = readLS(); const s = st.slots.find((x) => x.id === id); if (s) { s.open = b.open ? 1 : 0; writeLS(st); } }
        return { ok: true, status: 200, data: { ok: true } };
      }
      if (method === "DELETE") {
        const id = Number(params.get("id"));
        if (HAS_SUPABASE) {
          await sb("/rpc/admin_delete_slot", { method: "POST", body: JSON.stringify({ p_pin: adminPin, p_id: id }) });
        } else {
          const st = readLS();
          if (st.orders.some((o) => o.slot_id === id && o.status !== "cancelled")) return fail(400, "รอบนี้มีออเดอร์อยู่ ลบไม่ได้");
          st.slots = st.slots.filter((x) => x.id !== id);
          writeLS(st);
        }
        return { ok: true, status: 200, data: { ok: true } };
      }
    }

    // Settings
    if (pathname === "/api/admin/settings") {
      if (method === "GET") {
        const settings = HAS_SUPABASE ? await sbSettingsMap() : readLS().settings;
        const { admin_pin: _p, ...rest } = settings;
        void _p;
        return { ok: true, status: 200, data: { settings: rest } };
      }
      if (method === "PUT") {
        const updates: Record<string, string> = {};
        let newPin: string | null = null;
        for (const [k, v] of Object.entries(b)) {
          if (v === undefined) continue;
          if (k === "new_pin" && v) {
            const np = String(v);
            if (np.length < 4 || np.length > 32) return fail(400, "รหัสผ่านต้องยาว 4-32 ตัวอักษร");
            newPin = np;
            if (!HAS_SUPABASE) updates.admin_pin = np;
          } else if (k === "shop_open") {
            updates.shop_open = v === true || v === "1" || v === "true" ? "1" : "0";
          } else if (k === "promptpay_id") {
            const p = String(v).replace(/[^0-9]/g, "");
            if (!/^(\d{10}|\d{13})$/.test(p)) return fail(400, "เลขพร้อมเพย์ต้องเป็นเบอร์โทร 10 หลัก หรือเลขบัตรประชาชน 13 หลัก");
            updates.promptpay_id = p;
          } else if (k !== "new_pin") {
            updates[k] = String(v);
          }
        }
        if (HAS_SUPABASE) {
          await sb("/rpc/admin_save_settings", {
            method: "POST",
            body: JSON.stringify({ p_pin: adminPin, p_updates: updates, p_new_pin: newPin }),
          });
          if (newPin) {
            sessionStorage.setItem(ADMIN_PIN_KEY, newPin);
            sessionStorage.setItem(ADMIN_DEFAULT_KEY, newPin === "1234" ? "1" : "0");
          }
        } else {
          const st = readLS();
          Object.assign(st.settings, updates);
          writeLS(st);
        }
        return { ok: true, status: 200, data: { ok: true } };
      }
    }

    // Stats
    if (pathname === "/api/admin/stats" && method === "GET") {
      const today = bkk().date;
      const monthStart = `${today.slice(0, 8)}01`;
      const all = HAS_SUPABASE
        ? await sb<Pick<OrderRow, "slot_date" | "total" | "status" | "items" | "is_demo">[]>("/orders?select=slot_date,total,status,items,is_demo")
        : readLS().orders;
      const sales = all.filter((o) => !["awaiting_payment", "cancelled"].includes(o.status) && !o.is_demo);
      const days: Record<string, { revenue: number; orders: number; cups: number }> = {};
      for (let i = 6; i >= 0; i--) days[addDays(today, -i)] = { revenue: 0, orders: 0, cups: 0 };
      let todayRev = 0, todayOrders = 0, todayCups = 0, monthRev = 0, monthOrders = 0, monthCups = 0;
      const fruit: Record<string, number> = {}, granola: Record<string, number> = {}, size: Record<string, number> = {};
      for (const o of sales) {
        const cups = cupCount(o.items);
        if (days[o.slot_date]) { days[o.slot_date].revenue += o.total; days[o.slot_date].orders += 1; days[o.slot_date].cups += cups; }
        if (o.slot_date === today) { todayRev += o.total; todayOrders += 1; todayCups += cups; }
        if (o.slot_date >= monthStart) {
          monthRev += o.total; monthOrders += 1; monthCups += cups;
          for (const c of o.items) {
            size[c.size] = (size[c.size] ?? 0) + c.qty;
            granola[c.granola] = (granola[c.granola] ?? 0) + c.qty;
            for (const f of c.fruits) fruit[f] = (fruit[f] ?? 0) + c.qty;
            for (const a of c.addons) if (a.pick) granola[a.pick] = (granola[a.pick] ?? 0) + c.qty;
          }
        }
      }
      const rank = (m: Record<string, number>) => Object.entries(m).sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }));
      return {
        ok: true,
        status: 200,
        data: {
          today: { revenue: todayRev, orders: todayOrders, cups: todayCups },
          month: { revenue: monthRev, orders: monthOrders, cups: monthCups },
          days: Object.entries(days).map(([date, v]) => ({ date, ...v })),
          topFruit: rank(fruit),
          topGranola: rank(granola),
          sizes: rank(size),
          pendingSlips: all.filter((o) => o.status === "slip_review").length,
          demoCount: all.filter((o) => o.is_demo === 1).length,
        },
      };
    }

    // Clear demo
    if (pathname === "/api/admin/clear-demo" && method === "POST") {
      if (HAS_SUPABASE) {
        await sb("/rpc/admin_clear_demo", { method: "POST", body: JSON.stringify({ p_pin: adminPin }) });
      } else {
        const st = readLS();
        const usedIds = new Set(st.orders.filter((o) => !o.is_demo).map((o) => o.slot_id));
        st.orders = st.orders.filter((o) => !o.is_demo);
        st.slots = st.slots.filter((s) => !s.is_demo || usedIds.has(s.id));
        writeLS(st);
      }
      return { ok: true, status: 200, data: { ok: true } };
    }

    return fail(404, "not found");
  } catch (e) {
    const msg = e instanceof Error ? e.message : "เกิดข้อผิดพลาด";
    if (msg.toLowerCase().includes("unauthorized")) {
      if (typeof sessionStorage !== "undefined") {
        sessionStorage.removeItem(ADMIN_AUTH_KEY);
        sessionStorage.removeItem(ADMIN_PIN_KEY);
      }
      return fail(401, "หมดเวลาเซสชัน กรุณาเข้าสู่ระบบใหม่");
    }
    return fail(400, msg);
  }
}

export async function staticSlipSrc(code: string): Promise<string | null> {
  const upper = code.toUpperCase();
  if (HAS_SUPABASE) {
    const rows = await sb<(Pick<OrderRow, "code" | "nickname" | "total" | "has_slip" | "is_demo"> & { slip_data?: string | null })[]>(
      `/orders?select=code,nickname,total,has_slip,is_demo,slip_data&code=eq.${encodeURIComponent(upper)}`
    );
    const o = rows[0];
    if (!o) return null;
    if (o.slip_data) return o.slip_data;
    if (o.is_demo && o.has_slip) return demoSlipSvg(o);
    return null;
  }
  const st = readLS();
  if (st.slips[upper]) return st.slips[upper];
  const o = st.orders.find((x) => x.code === upper);
  if (o && o.is_demo && o.has_slip) return demoSlipSvg(o);
  return null;
}

function fail(status: number, error: string) {
  return { ok: false, status, data: { error } };
}
