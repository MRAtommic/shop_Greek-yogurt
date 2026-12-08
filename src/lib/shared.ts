// Shared types & helpers (safe for both server and client)

export type ItemKind = "size" | "fruit" | "granola" | "addon";

export type Item = {
  id: number;
  kind: ItemKind;
  name: string;
  emoji: string;
  price: number;
  available: number;
  sort: number;
  image: string | null;
  pick_from: string | null; // addon: 'granola' | 'fruit' | null
  grams: number | null;
  note: string | null;
};

export type CupInput = {
  sizeId: number;
  fruits: number[]; // item ids, duplicates allowed
  granolaId: number;
  addons: { id: number; pick?: number }[];
  qty: number;
};

export type CupSnap = {
  size: string;
  grams: number | null;
  fruits: string[];
  granola: string;
  addons: { name: string; price: number; pick?: string }[];
  qty: number;
  unit: number;
};

export type Dorm = { name: string; lat: number; lng: number };

export type OrderStatus =
  | "awaiting_payment"
  | "slip_review"
  | "queued"
  | "making"
  | "ready"
  | "delivered"
  | "cancelled";

export const STATUS_LABEL: Record<OrderStatus, string> = {
  awaiting_payment: "รอชำระเงิน",
  slip_review: "รอตรวจสลิป",
  queued: "รอทำ",
  making: "กำลังทำ",
  ready: "พร้อมส่ง",
  delivered: "ส่งแล้ว",
  cancelled: "ยกเลิก",
};

export const STATUS_FLOW: OrderStatus[] = [
  "slip_review",
  "queued",
  "making",
  "ready",
  "delivered",
];

export const ACTIVE_STATUSES: OrderStatus[] = [
  "awaiting_payment",
  "slip_review",
  "queued",
  "making",
  "ready",
];

export type OrderRow = {
  id: number;
  code: string;
  nickname: string;
  contact_type: string | null;
  contact: string | null;
  phone: string;
  dorm: string;
  spot: string;
  lat: number | null;
  lng: number | null;
  note: string | null;
  admin_note: string | null;
  slot_id: number;
  slot_date: string;
  slot_time: string;
  items: CupSnap[];
  total: number;
  status: OrderStatus;
  has_slip: number;
  is_demo: number;
  created_at: string;
  updated_at: string;
};

// ---------- Time helpers (Thailand, UTC+7) ----------
export function bkk(d: Date = new Date()) {
  const t = new Date(d.getTime() + 7 * 3600 * 1000);
  const iso = t.toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

export function slotMs(date: string, time: string) {
  return new Date(`${date}T${time}:00+07:00`).getTime();
}

export function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const TH_DAYS = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];
const TH_MONTHS = [
  "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
  "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.",
];

export function thaiDate(date: string, today?: string) {
  const d = new Date(`${date}T00:00:00Z`);
  const base = `${TH_DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${TH_MONTHS[d.getUTCMonth()]}`;
  if (today) {
    if (date === today) return `วันนี้ · ${d.getUTCDate()} ${TH_MONTHS[d.getUTCMonth()]}`;
    if (date === addDays(today, 1)) return `พรุ่งนี้ · ${d.getUTCDate()} ${TH_MONTHS[d.getUTCMonth()]}`;
  }
  return base;
}

export function money(n: number) {
  return `${n.toLocaleString("th-TH")}฿`;
}

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export type Urgency = "overdue" | "critical" | "soon" | "normal";

export function urgencyOf(minutesLeft: number): Urgency {
  if (minutesLeft < 0) return "overdue";
  if (minutesLeft <= 30) return "critical";
  if (minutesLeft <= 90) return "soon";
  return "normal";
}

export const URGENCY_LABEL: Record<Urgency, string> = {
  overdue: "เลยเวลาแล้ว!",
  critical: "ด่วนที่สุด",
  soon: "ใกล้ถึงรอบ",
  normal: "ปกติ",
};

export function countdownText(minutesLeft: number) {
  const abs = Math.abs(Math.round(minutesLeft));
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  const t = h > 0 ? `${h} ชม. ${m} นาที` : `${m} นาที`;
  return minutesLeft < 0 ? `เลยมา ${t}` : `อีก ${t}`;
}

export function cupCount(items: CupSnap[]) {
  return items.reduce((s, c) => s + c.qty, 0);
}

export function assetPath(p: string | null | undefined) {
  if (!p) return "";
  if (p.startsWith("http") || p.startsWith("data:")) return p;
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  return `${base}${p.startsWith("/") ? p : `/${p}`}`;
}

export function igUrl(handle: string | null | undefined) {
  const clean = String(handle ?? "").trim().replace(/^@+/, "").split(/[/?#\s]/)[0];
  return clean ? `https://www.instagram.com/${encodeURIComponent(clean)}/` : "";
}

export function mapsView(lat: number, lng: number) {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}
export function mapsNav(lat: number, lng: number) {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=motorcycling`;
}

export type RouteStopInput = { lat: number; lng: number };
export type OptimizedStop<T extends RouteStopInput> = T & {
  stopNo: number;
  legKm: number;
  cumKm: number;
};

/**
 * Nearest-neighbor + open-path 2-opt route optimizer from `start` across all delivery stops.
 * Clusters identical/co-located pins (<30m apart) consecutively to avoid revisiting the same dorm.
 */
export function optimizeDeliveryRoute<T extends RouteStopInput>(
  start: RouteStopInput,
  items: T[]
): { ordered: OptimizedStop<T>[]; totalKm: number; estMinutes: number } {
  if (items.length === 0) return { ordered: [], totalKm: 0, estMinutes: 0 };

  const remaining = items.map((item, idx) => ({ item, idx }));
  const seq: T[] = [];
  let cur: RouteStopInput = start;

  while (remaining.length > 0) {
    let bestPos = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = haversineKm(cur, remaining[i].item);
      if (d < bestDist) {
        bestDist = d;
        bestPos = i;
      }
    }
    const [picked] = remaining.splice(bestPos, 1);
    seq.push(picked.item);
    cur = picked.item;
  }

  // Open-path 2-opt pass (fixed start, no return to start required)
  const n = seq.length;
  if (n >= 3) {
    let improved = true;
    let guard = 0;
    while (improved && guard++ < 40) {
      improved = false;
      for (let i = 0; i < n - 1; i++) {
        for (let k = i + 1; k < n; k++) {
          const a = i === 0 ? start : seq[i - 1];
          const b = seq[i];
          const c = seq[k];
          const d = k < n - 1 ? seq[k + 1] : null;
          const before = haversineKm(a, b) + (d ? haversineKm(c, d) : 0);
          const after = haversineKm(a, c) + (d ? haversineKm(b, d) : 0);
          if (after + 1e-6 < before) {
            let l = i;
            let r = k;
            while (l < r) {
              const tmp = seq[l];
              seq[l] = seq[r];
              seq[r] = tmp;
              l++;
              r--;
            }
            improved = true;
          }
        }
      }
    }
  }

  let cumKm = 0;
  let prev: RouteStopInput = start;
  const ordered: OptimizedStop<T>[] = seq.map((item, idx) => {
    const legKm = haversineKm(prev, item);
    cumKm += legKm;
    prev = item;
    return { ...item, stopNo: idx + 1, legKm, cumKm };
  });

  // Approximate local delivery speed ~25 km/h + ~2 min per drop-off stop
  const estMinutes = Math.max(ordered.length * 2, Math.round((cumKm / 25) * 60 + ordered.length * 2));
  return { ordered, totalKm: cumKm, estMinutes };
}

/** Build a Google Maps multi-stop navigation URL (Google Maps URLs support up to 9 waypoints + destination = 10 stops per batch). */
export function mapsMultiRoute(start: RouteStopInput, stops: RouteStopInput[]): string {
  if (stops.length === 0) return mapsView(start.lat, start.lng);
  if (stops.length === 1) {
    return `https://www.google.com/maps/dir/?api=1&origin=${start.lat},${start.lng}&destination=${stops[0].lat},${stops[0].lng}&travelmode=driving`;
  }
  const batch = stops.slice(0, 10);
  const dest = batch[batch.length - 1];
  const mid = batch.slice(0, -1);
  const wp = mid.map((p) => `${p.lat},${p.lng}`).join("|");
  return `https://www.google.com/maps/dir/?api=1&origin=${start.lat},${start.lng}&destination=${dest.lat},${dest.lng}&waypoints=${encodeURIComponent(wp)}&travelmode=driving`;
}
