"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  Clock,
  Edit3,
  Instagram,
  LocateFixed,
  MapPin,
  Minus,
  Moon,
  Plus,
  ShoppingBag,
  Trash2,
  User,
  X,
} from "lucide-react";
import {
  assetPath,
  haversineKm,
  igUrl,
  money,
  STATUS_LABEL,
  thaiDate,
  type CupInput,
  type Dorm,
  type Item,
  type OrderStatus,
} from "@/lib/shared";
import { clientApi } from "@/lib/clientApi";
import type { LatLng } from "@/components/MapPicker";

const MapPicker = dynamic(() => import("@/components/MapPicker"), {
  ssr: false,
  loading: () => <div className="h-[230px] sm:h-[260px] animate-pulse rounded-2xl bg-cream-200" />,
});

type MenuData = {
  settings: {
    shop_name: string; shop_handle: string; shop_tagline: string; announcement: string;
    shop_open: boolean; closed_message: string; promptpay_name: string;
    lat: number; lng: number; radius_km: number; dorms: Dorm[]; fruits_per_cup: number; google_maps_key?: string;
  };
  items: Item[];
  dates: { date: string; slots: { id: number; time: string; open: boolean }[] }[];
  today: string;
};

const CART_KEY = "yg_cart_v1";
const PROFILE_KEY = "yg_profile_v1";
const LAST_ORDER_KEY = "yg_last_order_v1";
const MY_ORDERS_KEY = "yg_my_orders_v1";

type SavedOrder = { code: string; total: number; slotDate?: string; slotTime?: string };
type PhoneOrder = { code: string; slot_date: string; slot_time: string; total: number; status: OrderStatus; cups: number };

const FRUIT_DOT: Record<string, string> = {
  บลูเบอร์รี่: "#4A568C",
  สตรอว์เบอร์รี่: "#C94A4A",
  องุ่นไชมัสเคส: "#7EAB55",
  กล้วย: "#E5C14B",
  กีวี่: "#6E9A42",
  แอปเปิ้ล: "#BA3B3B",
  ส้ม: "#E28733",
};

export default function Storefront() {
  const router = useRouter();
  const [menu, setMenu] = useState<MenuData | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  // builder
  const [sizeId, setSizeId] = useState<number | null>(null);
  const [fruitCount, setFruitCount] = useState<Record<number, number>>({});
  const [dup, setDup] = useState(false);
  const [granolaId, setGranolaId] = useState<number | null>(null);
  const [addonOn, setAddonOn] = useState<Record<number, { pick?: number }>>({});
  const [qty, setQty] = useState(1);
  const [builderMsg, setBuilderMsg] = useState("");
  const [addedToast, setAddedToast] = useState(false);

  // cart + checkout
  const [cart, setCart] = useState<CupInput[]>([]);
  const [slotId, setSlotId] = useState<number | null>(null);
  const [dateSel, setDateSel] = useState<string>("");
  const [nickname, setNickname] = useState("");
  const [phone, setPhone] = useState("");
  const [contactType, setContactType] = useState<"IG" | "Line">("IG");
  const [contact, setContact] = useState("");
  const [dormName, setDormName] = useState("");
  const [dormPick, setDormPick] = useState("");
  const [spot, setSpot] = useState("");
  const [note, setNote] = useState("");
  const [pin, setPin] = useState<LatLng | null>(null);
  const [fly, setFly] = useState<{ lat: number; lng: number; n: number; setPin?: boolean } | null>(null);
  const [profileReady, setProfileReady] = useState(false);
  const [editingProfile, setEditingProfile] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");
  const [geoMsg, setGeoMsg] = useState("");
  const [trackOpen, setTrackOpen] = useState(false);
  const [trackInput, setTrackInput] = useState("");
  const [myOrders, setMyOrders] = useState<SavedOrder[]>([]);
  const [foundOrders, setFoundOrders] = useState<PhoneOrder[] | null>(null);
  const [trackErr, setTrackErr] = useState("");
  const [trackBusy, setTrackBusy] = useState(false);
  const logoTap = useRef({ count: 0, last: 0 });

  const load = useCallback(async () => {
    try {
      const r = await clientApi<MenuData>("/api/menu");
      if (!r.ok) throw new Error();
      const d = r.data;
      setMenu(d);
      setDateSel((cur) => {
        if (cur) return cur;
        const firstWithSlots = d.dates.find((x) => x.slots.some((s) => s.open));
        return firstWithSlots?.date ?? d.today;
      });
      setSizeId((cur) => cur ?? d.items.find((i) => i.kind === "size" && i.available)?.id ?? null);
    } catch {
      setLoadErr("โหลดเมนูไม่สำเร็จ ลองรีเฟรชหน้านี้อีกครั้งนะคะ");
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);

  // Restore cart, saved profile & recent orders
  useEffect(() => {
    try {
      const c = localStorage.getItem(CART_KEY);
      if (c) setCart(JSON.parse(c));
      const p = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? "null");
      if (p) {
        setNickname(p.nickname ?? ""); setPhone(p.phone ?? "");
        setContactType(p.contactType ?? "IG"); setContact(p.contact ?? "");
        setDormName(p.dormName ?? ""); setDormPick(p.dormPick ?? ""); setSpot(p.spot ?? "");
        if (p.pin) setPin(p.pin);
        if (p.nickname && p.phone && p.dormName && p.spot && p.pin) {
          setEditingProfile(false);
        }
      }
      const saved = JSON.parse(localStorage.getItem(MY_ORDERS_KEY) ?? "null") as SavedOrder[] | null;
      if (Array.isArray(saved) && saved.length) {
        setMyOrders(saved);
      } else {
        const last = localStorage.getItem(LAST_ORDER_KEY);
        if (last) setMyOrders([{ code: last, total: 0 }]);
      }
    } catch { /* ignore */ }
    setProfileReady(true);
  }, []);

  useEffect(() => {
    if (!profileReady) return;
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
  }, [cart, profileReady]);

  // Auto-save customer details immediately whenever edited so next visit requires zero re-typing
  useEffect(() => {
    if (!profileReady) return;
    localStorage.setItem(
      PROFILE_KEY,
      JSON.stringify({ nickname, phone, contactType, contact, dormName, dormPick, spot, pin })
    );
  }, [profileReady, nickname, phone, contactType, contact, dormName, dormPick, spot, pin]);

  // Lock body scroll while popup card is open
  useEffect(() => {
    if (!checkoutOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [checkoutOpen]);

  const items = menu?.items ?? [];
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const sizes = items.filter((i) => i.kind === "size");
  const fruits = items.filter((i) => i.kind === "fruit");
  const granolas = items.filter((i) => i.kind === "granola");
  const addons = items.filter((i) => i.kind === "addon");
  const need = menu?.settings.fruits_per_cup ?? 3;
  const picked = Object.values(fruitCount).reduce((a, b) => a + b, 0);

  const unitPrice = (c: { sizeId: number; addons: { id: number }[] }) =>
    (byId.get(c.sizeId)?.price ?? 0) + c.addons.reduce((s, a) => s + (byId.get(a.id)?.price ?? 0), 0);

  const builderUnit = sizeId
    ? unitPrice({ sizeId, addons: Object.keys(addonOn).map((id) => ({ id: Number(id) })) })
    : 0;
  const builderReady = !!(sizeId && picked === need && granolaId);
  const cartTotal = cart.reduce((s, c) => s + unitPrice(c) * c.qty, 0);
  const cartCups = cart.reduce((s, c) => s + c.qty, 0);

  function tapFruit(id: number) {
    setBuilderMsg("");
    setFruitCount((cur) => {
      const n = cur[id] ?? 0;
      const total = Object.values(cur).reduce((a, b) => a + b, 0);
      if (!dup) {
        if (n > 0) { const { [id]: _, ...rest } = cur; void _; return rest; }
        if (total >= need) return cur;
        return { ...cur, [id]: 1 };
      }
      if (total >= need) return cur;
      return { ...cur, [id]: n + 1 };
    });
  }
  function minusFruit(id: number) {
    setFruitCount((cur) => {
      const n = cur[id] ?? 0;
      if (n <= 1) { const { [id]: _, ...rest } = cur; void _; return rest; }
      return { ...cur, [id]: n - 1 };
    });
  }
  function toggleDup(v: boolean) {
    setDup(v);
    if (!v) setFruitCount({});
  }

  function addToCart(openPopup = false) {
    if (!sizeId) return setBuilderMsg("เลือกไซส์ก่อนนะคะ");
    if (picked !== need) return setBuilderMsg(`เลือกผลไม้ให้ครบ ${need} อย่างก่อนนะคะ (ตอนนี้ ${picked})`);
    if (!granolaId) return setBuilderMsg("เลือกกราโนล่า 1 อย่างด้วยนะคะ");
    const ad: CupInput["addons"] = [];
    for (const [id, v] of Object.entries(addonOn)) {
      const a = byId.get(Number(id));
      if (a?.pick_from && !v.pick) return setBuilderMsg(`เลือกชนิดของ "${a.name}" ด้วยนะคะ`);
      ad.push({ id: Number(id), pick: v.pick });
    }
    const flat = Object.entries(fruitCount).flatMap(([id, n]) => Array(n).fill(Number(id)));
    setCart((c) => [...c, { sizeId, fruits: flat, granolaId, addons: ad, qty }]);
    setFruitCount({}); setGranolaId(null); setAddonOn({}); setQty(1); setBuilderMsg("");
    if (openPopup) {
      setErr("");
      setCheckoutOpen(true);
    } else {
      setAddedToast(true);
      setTimeout(() => setAddedToast(false), 3500);
    }
  }

  function openCheckout() {
    setErr("");
    setCheckoutOpen(true);
  }

  const todaySlots = menu?.dates.find((d) => d.date === dateSel)?.slots ?? [];

  function onPickDorm(name: string) {
    setDormPick(name);
    if (!name) return;
    setDormName(name);
    const d = menu?.settings.dorms.find((x) => x.name === name);
    if (d) {
      setPin({ lat: d.lat, lng: d.lng });
      setFly({ lat: d.lat, lng: d.lng, n: Date.now(), setPin: true });
    }
  }

  function useMyLocation() {
    setGeoMsg("");
    if (!navigator.geolocation) return setGeoMsg("เบราว์เซอร์นี้ไม่รองรับตำแหน่ง ปักหมุดเองบนแผนที่ได้เลยนะคะ");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const ll = { lat: p.coords.latitude, lng: p.coords.longitude };
        setPin(ll);
        setFly({ ...ll, n: Date.now(), setPin: true });
      },
      () => setGeoMsg("ดึงตำแหน่งไม่ได้ (อาจยังไม่อนุญาต) ปักหมุดเองบนแผนที่ได้เลยนะคะ"),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  const shop = menu ? { lat: menu.settings.lat, lng: menu.settings.lng } : null;
  const distKm = pin && shop ? haversineKm(shop, pin) : null;
  const outOfArea = !!(menu && distKm !== null && menu.settings.radius_km > 0 && distKm > menu.settings.radius_km);
  const hasSavedProfile = !!(nickname.trim() && /^0\d{8,9}$/.test(phone.replace(/[\s-]/g, "")) && dormName.trim() && spot.trim() && pin && !outOfArea);

  async function submit() {
    setErr("");
    if (!menu) return;
    if (!cart.length) return setErr("ตะกร้ายังว่างอยู่นะคะ");
    if (!slotId) return setErr("เลือกรอบจัดส่งก่อนนะคะ");
    if (!nickname.trim()) { setEditingProfile(true); return setErr("กรอกชื่อเล่นด้วยนะคะ"); }
    if (!/^0\d{8,9}$/.test(phone.replace(/[\s-]/g, ""))) { setEditingProfile(true); return setErr("เบอร์โทรไม่ถูกต้อง (เช่น 0812345678)"); }
    if (!dormName.trim()) { setEditingProfile(true); return setErr("ระบุชื่อหอพัก/สถานที่ด้วยนะคะ"); }
    if (!spot.trim()) { setEditingProfile(true); return setErr("ระบุจุดนัดรับ/เลขห้องด้วยนะคะ"); }
    if (!pin) { setEditingProfile(true); return setErr("ปักหมุดที่อยู่จัดส่งบนแผนที่ด้วยนะคะ"); }
    if (outOfArea) { setEditingProfile(true); return setErr("ตำแหน่งนี้อยู่นอกพื้นที่จัดส่งค่ะ"); }
    setSubmitting(true);
    try {
      const r = await clientApi<{ code: string; total: number }>("/api/orders", "POST", {
        cups: cart, slotId, nickname, phone, contactType, contact,
        dorm: dormName, spot, lat: pin.lat, lng: pin.lng, note,
      });
      if (!r.ok) {
        setErr(r.data.error ?? "สั่งซื้อไม่สำเร็จ");
        load();
        return;
      }
      const pickedSlot = todaySlots.find((x) => x.id === slotId);
      const nextSaved: SavedOrder[] = [
        { code: r.data.code, total: r.data.total, slotDate: dateSel, slotTime: pickedSlot?.time },
        ...myOrders.filter((x) => x.code !== r.data.code),
      ].slice(0, 10);
      localStorage.setItem(LAST_ORDER_KEY, r.data.code);
      localStorage.setItem(MY_ORDERS_KEY, JSON.stringify(nextSaved));
      setCart([]);
      setCheckoutOpen(false);
      router.push(`/order?code=${r.data.code}`);
    } catch {
      setErr("เชื่อมต่อไม่ได้ ลองใหม่อีกครั้งนะคะ");
    } finally {
      setSubmitting(false);
    }
  }

  if (loadErr) return <div className="p-10 text-center text-berry-700">{loadErr}</div>;
  if (!menu)
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream-100">
        <div className="font-cute text-base text-cocoa-500">กำลังโหลดเมนู…</div>
      </div>
    );

  const s = menu.settings;
  const closed = !s.shop_open;

  async function onTrackSubmit(e: React.FormEvent) {
    e.preventDefault();
    setTrackErr("");
    setFoundOrders(null);
    const q = trackInput.trim();
    if (!q) return;
    const digits = q.replace(/[\s-]/g, "");
    if (/^0\d{8,9}$/.test(digits)) {
      setTrackBusy(true);
      const r = await clientApi<{ orders: PhoneOrder[] }>(`/api/orders?phone=${encodeURIComponent(digits)}`);
      setTrackBusy(false);
      if (!r.ok) return setTrackErr(r.data.error ?? "ค้นหาไม่สำเร็จ");
      if (!r.data.orders.length) return setTrackErr("ไม่พบออเดอร์ของเบอร์นี้");
      setFoundOrders(r.data.orders);
      return;
    }
    router.push(`/order?code=${q.toUpperCase()}`);
  }

  function onLogoTap(e: React.MouseEvent) {
    const now = Date.now();
    if (now - logoTap.current.last > 1800) logoTap.current.count = 0;
    logoTap.current.last = now;
    logoTap.current.count += 1;
    if (logoTap.current.count >= 5) {
      e.preventDefault();
      logoTap.current.count = 0;
      router.push("/admin");
    }
  }

  return (
    <div className="min-h-screen bg-cream-100 pb-28">
      {/* top bar */}
      <header className="sticky top-0 z-30 border-b border-cream-300/70 bg-cream-50/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <a href="#" onClick={onLogoTap} className="flex select-none items-center gap-3 text-left">
            <Image
              src={assetPath("/images/shop-logo.png")}
              alt={s.shop_name}
              width={40}
              height={40}
              className="h-10 w-10 rounded-full object-cover shadow-soft ring-1 ring-cream-300"
            />
            <span className="font-cute text-lg font-bold text-cocoa-800">{s.shop_name}</span>
            {closed && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-berry-200 bg-berry-50 px-2.5 py-0.5 text-[11px] font-bold text-berry-700">
                <span className="h-1.5 w-1.5 rounded-full bg-berry-600" />
                <span className="hidden sm:inline">ปิดรับออเดอร์ชั่วคราว</span>
                <span className="sm:hidden">ร้านปิด</span>
              </span>
            )}
          </a>
          <nav className="flex items-center gap-1 text-xs font-medium text-cocoa-600 sm:gap-1.5 sm:text-sm">
            <a href="#build" className="hidden rounded-full px-3.5 py-1.5 hover:bg-cream-200/70 sm:inline-block">{closed ? "ดูเมนู" : "สั่งเลย"}</a>
            <button onClick={() => setTrackOpen((v) => !v)} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 hover:bg-cream-200/70 sm:px-3.5">
              <span>เช็กออเดอร์</span>
              {myOrders.length > 0 && (
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-cocoa-800 px-1 text-[10px] font-bold text-white">
                  {myOrders.length}
                </span>
              )}
            </button>
            <button
              onClick={() => { if (cart.length > 0 && !closed) openCheckout(); else document.getElementById("build")?.scrollIntoView({ behavior: "smooth" }); }}
              className="relative inline-flex items-center gap-1 rounded-full border border-cream-300 bg-white px-3 py-1.5 text-cocoa-700 shadow-soft hover:bg-cream-50 sm:gap-1.5 sm:px-3.5"
            >
              <ShoppingBag className="h-3.5 w-3.5 text-caramel-500 sm:h-4 sm:w-4" />
              <span>ตะกร้า</span>
              {cartCups > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-caramel-500 px-1 text-[11px] font-bold text-white">
                  {cartCups}
                </span>
              )}
            </button>
          </nav>
        </div>
      </header>

      {trackOpen && (
        <div className="border-b border-cream-300 bg-white px-4 py-4 shadow-soft">
          <div className="mx-auto max-w-5xl space-y-3">
            <form onSubmit={onTrackSubmit} className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-cocoa-500">ค้นหาด้วยเลขออเดอร์ (เช่น YG...) หรือเบอร์โทรที่ใช้สั่ง</span>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  className="field min-w-0 flex-1 !py-2 text-sm sm:!w-64 sm:!flex-none"
                  value={trackInput}
                  onChange={(e) => { setTrackInput(e.target.value); setTrackErr(""); }}
                  placeholder="เลขออเดอร์ หรือ เบอร์โทร 08x..."
                />
                <button className="btn-primary btn-sm" disabled={!trackInput.trim() || trackBusy}>
                  {trackBusy ? "กำลังค้นหา…" : "เช็กสถานะ"}
                </button>
              </div>
            </form>
            {trackErr && <p className="text-right text-xs text-berry-700">{trackErr}</p>}
            {foundOrders && (
              <div className="flex flex-wrap gap-2 border-t border-dashed border-cream-300 pt-3">
                <span className="self-center text-xs text-cocoa-400">พบออเดอร์:</span>
                {foundOrders.map((o) => (
                  <Link key={o.code} href={`/order?code=${o.code}`} className="rounded-2xl border border-cream-300 bg-cream-50 px-3 py-1.5 text-xs hover:border-caramel-400">
                    <span className="font-bold text-caramel-600">{o.code}</span>
                    <span className="text-cocoa-500"> · {thaiDate(o.slot_date)} {o.slot_time} น. · {money(o.total)} · {STATUS_LABEL[o.status]}</span>
                  </Link>
                ))}
              </div>
            )}
            {myOrders.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-t border-dashed border-cream-300 pt-3">
                <span className="text-xs text-cocoa-400">ออเดอร์ล่าสุดในเครื่องนี้:</span>
                {myOrders.map((m) => (
                  <Link key={m.code} href={`/order?code=${m.code}`} className="rounded-full border border-cream-300 bg-cream-50 px-3 py-1 text-xs font-semibold text-cocoa-700 hover:border-caramel-400">
                    <span className="text-caramel-600">{m.code}</span>
                    {m.total > 0 && <span className="font-normal text-cocoa-500"> · {money(m.total)}</span>}
                    {m.slotTime && <span className="font-normal text-cocoa-400"> ({m.slotTime} น.)</span>}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {closed && (
        <div className="mx-auto mt-5 max-w-5xl px-4">
          <div className="pop relative overflow-hidden rounded-3xl border-2 border-berry-200 bg-white px-5 py-5 shadow-card sm:px-7 sm:py-6">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-berry-50 text-berry-600 ring-1 ring-berry-100">
                  <Moon className="h-6 w-6" />
                </span>
                <div>
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-berry-600 px-3 py-0.5 text-[11px] font-bold text-white">
                    <span className="h-1.5 w-1.5 rounded-full bg-white/90" /> ปิดรับออเดอร์ชั่วคราว
                  </div>
                  <h2 className="mt-1.5 font-cute text-xl font-bold text-cocoa-800 sm:text-2xl">
                    ตอนนี้ร้านพักผ่อนชั่วคราวนะคะ
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-cocoa-600">{s.closed_message}</p>
                </div>
              </div>
              <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:shrink-0">
                <button
                  type="button"
                  onClick={() => setTrackOpen(true)}
                  className="btn-soft btn-sm flex-1 sm:flex-initial"
                >
                  เช็กออเดอร์เดิม
                </button>
                {igUrl(s.shop_handle) && (
                  <a href={igUrl(s.shop_handle)} target="_blank" rel="noreferrer" className="btn-soft btn-sm flex-1 sm:flex-initial">
                    <Instagram className="h-3.5 w-3.5 text-caramel-600" /> ทัก IG ร้าน
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Hero */}
      <section className="border-b border-cream-300/60 bg-cream-50/60">
        <div className="mx-auto grid max-w-5xl items-center gap-6 px-4 py-8 md:grid-cols-[1.05fr_0.95fr] md:gap-10 md:py-12">
          <div className="order-2 md:order-1">
            {s.shop_tagline && (
              <p className="text-xs font-semibold tracking-wide text-caramel-600">{s.shop_tagline}</p>
            )}
            <h1 className="mt-3 font-cute text-3xl font-bold leading-[1.35] text-cocoa-800 sm:text-4xl md:text-5xl">
              {s.shop_name}
            </h1>
            <p className="mt-4 max-w-md text-sm leading-[1.75] text-cocoa-500 sm:text-[15px]">
              เลือกผลไม้สด {need} อย่าง กราโนล่า 1 อย่าง ทำสดใหม่ตามรอบจัดส่ง
              พร้อมแถมน้ำผึ้งให้ทุกถ้วย
            </p>
            {s.announcement && (
              <p className="mt-5 inline-block rounded-2xl border border-cream-300 bg-white px-4 py-2 text-xs font-medium leading-relaxed text-cocoa-600">
                {s.announcement}
              </p>
            )}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {closed ? (
                <>
                  <span className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-berry-200 bg-berry-50 px-6 py-3 font-cute text-base font-bold text-berry-700 sm:w-auto">
                    <Clock className="h-4 w-4" /> งดรับออเดอร์ชั่วคราว
                  </span>
                  <a href="#build" className="btn-soft w-full !py-3 sm:w-auto">ดูเมนูของร้าน ↓</a>
                </>
              ) : (
                <a href="#build" className="btn-primary w-full !py-3 !text-base sm:w-auto sm:!px-7">เลือกเมนูสั่งเลย</a>
              )}
            </div>
          </div>
          <div className="order-1 md:order-2">
            <div className="relative overflow-hidden rounded-3xl border-4 border-white shadow-card md:rounded-[2rem]">
              <Image src={assetPath("/images/hero-bowls.jpg")} alt="กรีกโยเกิร์ตโฮมเมด" width={1200} height={896} priority className={`h-auto w-full object-cover transition ${closed ? "opacity-80 saturate-[0.8]" : ""}`} />
              {closed && (
                <div className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-berry-600/95 px-3.5 py-1.5 font-cute text-xs font-bold text-white shadow-card backdrop-blur-xs">
                  <Moon className="h-3.5 w-3.5" /> ร้านปิดชั่วคราว
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Builder */}
      <section id="build" className="mx-auto max-w-5xl scroll-mt-20 px-4 pt-8">
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-cute text-2xl font-bold leading-[1.35] text-cocoa-800 md:text-3xl">จัดถ้วยของคุณ</h2>
          <span className="text-xs text-cocoa-400">เลือกเมนูแล้วกดสั่งได้เลย</span>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="space-y-5">
            {/* 01 Size */}
            <div className="card p-5">
              <div className="mb-4 flex items-center gap-2.5">
                <span className="text-xs font-bold tracking-wider text-caramel-600">01</span>
                <h3 className="font-cute text-lg font-semibold">เลือกขนาดถ้วย</h3>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {sizes.map((z) => {
                  const on = sizeId === z.id;
                  return (
                    <button key={z.id} disabled={!z.available} onClick={() => setSizeId(z.id)}
                      className={`relative flex items-center gap-4 rounded-2xl border-2 p-3 text-left transition active:scale-[0.99] ${on ? "border-caramel-500 bg-caramel-50/70" : "border-cream-300 bg-cream-50/50 hover:border-caramel-400/60"} ${!z.available ? "opacity-50" : ""}`}>
                      {z.image && (
                        <Image src={assetPath(z.image)} alt={z.name} width={80} height={80} className="h-20 w-20 shrink-0 rounded-xl object-cover" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="font-cute text-lg font-bold text-cocoa-800">{z.name}</div>
                        <div className="text-xs text-cocoa-400">กรีก {z.grams} กรัม</div>
                        <div className="mt-1 font-cute text-xl font-bold text-caramel-600">{z.price}฿</div>
                      </div>
                      {on && (
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-caramel-500 text-white">
                          <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                        </span>
                      )}
                      {!z.available && <span className="absolute right-3 top-2.5 rounded-full bg-berry-600 px-2 py-0.5 text-[10px] font-bold text-white">หมด</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 02 Fruits */}
            <div className="card p-5">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-bold tracking-wider text-caramel-600">02</span>
                  <h3 className="font-cute text-lg font-semibold">เลือกผลไม้ ({need} อย่าง)</h3>
                </div>
                <span className={`rounded-full px-3 py-0.5 text-xs font-bold ${picked === need ? "bg-sage-100 text-sage-700" : "bg-cream-200 text-cocoa-500"}`}>
                  {picked} / {need}
                </span>
              </div>
              <label className="mb-4 mt-2 flex cursor-pointer items-center gap-2 text-xs text-cocoa-500">
                <input type="checkbox" checked={dup} onChange={(e) => toggleDup(e.target.checked)} className="h-4 w-4 accent-caramel-500" />
                เลือกผลไม้ชนิดเดียวกันซ้ำได้ (เช่น สตรอว์เบอร์รี่ ×2)
              </label>
              <div className="flex flex-wrap gap-2">
                {fruits.map((f) => {
                  const n = fruitCount[f.id] ?? 0;
                  const full = picked >= need && n === 0;
                  const dot = FRUIT_DOT[f.name] ?? "#C45D32";
                  return (
                    <div key={f.id} className="relative">
                      <button disabled={!f.available || (full && !dup) || (dup && picked >= need)} onClick={() => tapFruit(f.id)}
                        className={`chip min-h-[42px] ${n > 0 ? "chip-on" : ""} ${!f.available ? "line-through opacity-40" : ""} ${full ? "opacity-40" : ""}`}>
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: dot }} />
                        <span>{f.name}</span>
                        {!f.available && <span className="text-[10px] font-bold text-berry-600 no-underline">หมด</span>}
                        {n > 0 && dup && <span className="ml-0.5 rounded-full bg-caramel-500 px-1.5 text-xs text-white">×{n}</span>}
                      </button>
                      {n > 0 && dup && (
                        <button onClick={() => minusFruit(f.id)} aria-label={`ลด ${f.name}`}
                          className="absolute -right-1.5 -top-2 flex h-5 w-5 items-center justify-center rounded-full border border-caramel-500 bg-white text-xs font-bold text-caramel-600">
                          −
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 03 Granola */}
            <div className="card p-5">
              <div className="mb-4 flex items-center gap-2.5">
                <span className="text-xs font-bold tracking-wider text-caramel-600">03</span>
                <h3 className="font-cute text-lg font-semibold">เลือกกราโนล่า (1 อย่าง)</h3>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {granolas.map((g) => {
                  const on = granolaId === g.id;
                  return (
                    <button key={g.id} disabled={!g.available} onClick={() => setGranolaId(g.id)}
                      className={`relative flex items-center gap-3.5 rounded-2xl border-2 p-3 text-left transition active:scale-[0.99] ${on ? "border-caramel-500 bg-caramel-50/70" : "border-cream-300 bg-cream-50/50 hover:border-caramel-400/60"} ${!g.available ? "opacity-50" : ""}`}>
                      {g.image && <Image src={assetPath(g.image)} alt={g.name} width={52} height={52} className="h-13 w-13 shrink-0 rounded-full object-cover ring-2 ring-white" />}
                      <span className="flex-1 font-cute font-semibold leading-tight text-cocoa-800">
                        {g.name}{!g.available && <span className="ml-1 text-[10px] text-berry-600">(หมด)</span>}
                      </span>
                      {on && (
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-caramel-500 text-white">
                          <Check className="h-3 w-3" strokeWidth={2.5} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Add-on */}
            {addons.length > 0 && (
              <div className="card p-5">
                <div className="mb-4 flex items-center gap-2.5">
                  <span className="text-xs font-bold tracking-wider text-honey-600">เพิ่มเติม</span>
                  <h3 className="font-cute text-lg font-semibold">Add-on (ไม่บังคับ)</h3>
                </div>
                <div className="space-y-3">
                  {addons.map((a) => {
                    const on = !!addonOn[a.id];
                    const options = a.pick_from ? items.filter((i) => i.kind === a.pick_from) : [];
                    return (
                      <div key={a.id} className={`rounded-2xl border-2 p-3.5 transition ${on ? "border-honey-400 bg-honey-50/60" : "border-cream-300 bg-cream-50/50"} ${!a.available ? "opacity-50" : ""}`}>
                        <label className="flex cursor-pointer items-center justify-between gap-3">
                          <span className="flex items-center gap-2.5 font-medium text-cocoa-800">
                            <input type="checkbox" disabled={!a.available} checked={on} className="h-4 w-4 accent-caramel-500"
                              onChange={(e) => setAddonOn((cur) => { const c = { ...cur }; if (e.target.checked) c[a.id] = {}; else delete c[a.id]; return c; })} />
                            {a.name}{!a.available && <span className="text-[10px] font-bold text-berry-600">(หมด)</span>}
                          </span>
                          <span className="font-cute font-bold text-caramel-600">+{a.price}฿</span>
                        </label>
                        {on && options.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-2">
                            {options.map((o) => (
                              <button key={o.id} disabled={!o.available} onClick={() => setAddonOn((c) => ({ ...c, [a.id]: { pick: o.id } }))}
                                className={`chip ${addonOn[a.id]?.pick === o.id ? "chip-on" : ""} ${!o.available ? "opacity-40" : ""}`}>{o.name}</button>
                            ))}
                          </div>
                        )}
                        {a.note && <p className="mt-1.5 text-xs text-cocoa-400">{a.note}</p>}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Sticky Right Sidebar: Current Cup + Cart */}
          <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
            <div className="card overflow-hidden">
              <div className="border-b border-cream-300/70 bg-cream-50 px-5 py-3.5 font-cute text-base font-bold text-cocoa-800">
                สรุปถ้วยนี้
              </div>
              <div className="space-y-3 p-5 text-sm">
                <Row k="ไซส์" v={sizeId ? `${byId.get(sizeId)?.name}` : "—"} />
                <Row k="ผลไม้" v={picked ? Object.entries(fruitCount).map(([id, n]) => `${byId.get(Number(id))?.name}${n > 1 ? ` ×${n}` : ""}`).join(", ") : "—"} />
                <Row k="กราโนล่า" v={granolaId ? byId.get(granolaId)?.name ?? "—" : "—"} />
                {Object.keys(addonOn).length > 0 && (
                  <Row k="Add-on" v={Object.entries(addonOn).map(([id, v]) => `${byId.get(Number(id))?.name}${v.pick ? ` (${byId.get(v.pick)?.name})` : ""}`).join(", ")} />
                )}
                <Row k="ของแถม" v="น้ำผึ้ง 1 กระปุก (ฟรี)" />
                <div className="flex items-center justify-between border-t border-dashed border-cream-300 pt-3">
                  <span className="text-cocoa-500">จำนวน</span>
                  <div className="flex items-center gap-2">
                    <button className="flex h-8 w-8 items-center justify-center rounded-full border border-cream-300 bg-white text-cocoa-700 hover:bg-cream-50" onClick={() => setQty((q) => Math.max(1, q - 1))}>
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-6 text-center font-bold">{qty}</span>
                    <button className="flex h-8 w-8 items-center justify-center rounded-full border border-cream-300 bg-white text-cocoa-700 hover:bg-cream-50" onClick={() => setQty((q) => Math.min(20, q + 1))}>
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex items-end justify-between">
                  <span className="text-cocoa-500">รวมถ้วยนี้</span>
                  <span className="font-cute text-3xl font-bold text-caramel-600">{money(builderUnit * qty)}</span>
                </div>
                {builderMsg && <p className="rounded-xl bg-berry-50 px-3 py-2 text-xs font-medium text-berry-700">{builderMsg}</p>}
                {addedToast && <p className="rounded-xl bg-sage-50 px-3 py-2 text-xs font-medium text-sage-700">เพิ่มถ้วยลงตะกร้าแล้ว</p>}
                <div className="space-y-2 pt-1">
                  {closed ? (
                    <div className="rounded-2xl border border-berry-200 bg-berry-50 px-4 py-3 text-center text-xs font-semibold text-berry-700">
                      ขณะนี้ร้านปิดรับออเดอร์ชั่วคราว (ดูเมนูไว้ก่อนได้ค่ะ)
                    </div>
                  ) : cart.length === 0 || builderReady ? (
                    <>
                      <button onClick={() => addToCart(true)} disabled={closed} className="btn-primary w-full !py-3">
                        {cart.length > 0 ? "เพิ่มถ้วยนี้ & กรอกที่อยู่" : "สั่งถ้วยนี้ & กรอกที่อยู่"} <ArrowRight className="h-4 w-4" />
                      </button>
                      <button onClick={() => addToCart(false)} disabled={closed} className="btn-soft w-full !py-2.5">
                        + ใส่ตะกร้าไว้ก่อน (สั่งหลายถ้วย)
                      </button>
                    </>
                  ) : (
                    <button onClick={() => addToCart(false)} disabled={closed} className="btn-soft w-full !py-2.5">
                      + เพิ่มถ้วยนี้ลงตะกร้า
                    </button>
                  )}
                </div>
              </div>
            </div>

            {cart.length > 0 && (
              <div className="card p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-cute text-base font-bold text-cocoa-800">ตะกร้า ({cartCups} ถ้วย)</h3>
                  <span className="font-cute text-lg font-bold text-caramel-600">{money(cartTotal)}</span>
                </div>
                <div className="mb-4 max-h-48 space-y-2 overflow-y-auto pr-1 text-xs">
                  {cart.map((c, i) => (
                    <div key={i} className="flex items-start justify-between gap-2 rounded-xl border border-cream-200 bg-cream-50 p-2.5">
                      <div>
                        <div className="font-semibold text-cocoa-800">{byId.get(c.sizeId)?.name} × {c.qty}</div>
                        <div className="text-cocoa-500">{summarizeFruits(c.fruits, byId)}</div>
                      </div>
                      <button onClick={() => setCart((x) => x.filter((_, j) => j !== i))} className="text-cocoa-400 hover:text-berry-600" aria-label="ลบ">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
                <button onClick={openCheckout} disabled={closed} className="btn-primary w-full !py-3">
                  {closed ? "ร้านปิดรับออเดอร์ชั่วคราว" : <>กรอกข้อมูลจัดส่ง ({cartCups} ถ้วย) <ArrowRight className="h-4 w-4" /></>}
                </button>
              </div>
            )}
          </aside>
        </div>
      </section>

      <footer className="mx-auto mt-16 max-w-5xl px-4 text-center text-xs text-cocoa-400">
        <p className="font-cute text-sm font-semibold text-cocoa-500">{s.shop_name}</p>
        <p className="mt-1">ทำสดใหม่ ส่งเป็นรอบ</p>
        {s.shop_handle && (
          igUrl(s.shop_handle) ? (
            <a
              href={igUrl(s.shop_handle)}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-cream-300 bg-white px-4 py-1.5 text-xs font-semibold text-cocoa-700 shadow-soft hover:border-caramel-400 hover:text-caramel-600"
            >
              <Instagram className="h-3.5 w-3.5" /> ติดต่อ IG {s.shop_handle}
            </a>
          ) : (
            <p className="mt-2 font-medium text-cocoa-500">{s.shop_handle}</p>
          )
        )}
      </footer>

      {/* Mobile floating cart button */}
      {cartCups > 0 && !checkoutOpen && !closed && (
        <button
          onClick={openCheckout}
          className="fixed inset-x-4 bottom-4 z-30 flex items-center justify-between rounded-full bg-cocoa-800 px-5 py-3 text-white shadow-float md:hidden"
        >
          <span className="text-sm font-medium">{cartCups} ถ้วยในตะกร้า</span>
          <span className="font-cute text-lg font-bold">{money(cartTotal)} · กรอกจัดส่ง →</span>
        </button>
      )}

      {/* ===================== POPUP CHECKOUT CARD ===================== */}
      {checkoutOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-cocoa-900/55 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setCheckoutOpen(false)}
        >
          <div
            className="pop flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-float sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-cream-200 bg-cream-50 px-5 py-4">
              <div>
                <h2 className="font-cute text-xl font-bold text-cocoa-800">เลือกรอบส่ง & ที่อยู่จัดส่ง</h2>
                <p className="text-xs text-cocoa-400">ข้อมูลผู้รับและหมุดแผนที่จะถูกจดจำไว้สำหรับครั้งถัดไปอัตโนมัติ</p>
              </div>
              <button
                onClick={() => setCheckoutOpen(false)}
                aria-label="ปิด"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-cream-300 bg-white text-cocoa-600 hover:bg-cream-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {cart.length === 0 ? (
                <div className="py-10 text-center text-sm text-cocoa-400">
                  <p>ตะกร้าว่างอยู่</p>
                  <button onClick={() => setCheckoutOpen(false)} className="btn-primary mt-4">กลับไปเลือกเมนู</button>
                </div>
              ) : (
                <>
                  {/* 1. Cart items summary */}
                  <div className="rounded-2xl border border-cream-300/80 bg-cream-50/70 p-4">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="font-cute text-sm font-bold text-cocoa-700">รายการสั่งซื้อ ({cartCups} ถ้วย)</span>
                      <button onClick={() => setCheckoutOpen(false)} className="text-xs font-semibold text-caramel-600 hover:underline">
                        + สั่งเพิ่มอีกถ้วย
                      </button>
                    </div>
                    <div className="divide-y divide-dashed divide-cream-300 text-sm">
                      {cart.map((c, i) => (
                        <div key={i} className="flex items-start justify-between gap-2 py-2 first:pt-0 last:pb-0">
                          <div>
                            <div className="font-semibold text-cocoa-800">{byId.get(c.sizeId)?.name} × {c.qty}</div>
                            <div className="text-xs text-cocoa-500">
                              {summarizeFruits(c.fruits, byId)} · {byId.get(c.granolaId)?.name}
                              {c.addons.map((a) => ` + ${byId.get(a.id)?.name}${a.pick ? ` (${byId.get(a.pick)?.name})` : ""}`).join("")}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2.5">
                            <span className="font-cute font-bold text-cocoa-800">{money(unitPrice(c) * c.qty)}</span>
                            <button onClick={() => setCart((x) => x.filter((_, j) => j !== i))} className="text-cocoa-400 hover:text-berry-600" aria-label="ลบ">
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 2. Delivery Slot */}
                  <div className="rounded-2xl border border-cream-300/80 p-4">
                    <h3 className="mb-2.5 flex items-center gap-2 font-cute text-base font-semibold text-cocoa-800">
                      <Clock className="h-4 w-4 text-caramel-500" /> เลือกรอบจัดส่ง
                    </h3>
                    <div className="mb-3 flex flex-wrap gap-2">
                      {menu.dates.slice(0, 6).map((d) => {
                        const openCount = d.slots.filter((sl) => sl.open).length;
                        return (
                          <button
                            key={d.date}
                            disabled={openCount === 0}
                            onClick={() => { setDateSel(d.date); setSlotId(null); }}
                            className={`rounded-2xl border px-3 py-1.5 text-xs font-semibold transition ${
                              dateSel === d.date
                                ? "border-caramel-500 bg-caramel-50 text-caramel-700"
                                : openCount > 0
                                  ? "border-cream-300 bg-white text-cocoa-600 hover:border-caramel-400"
                                  : "cursor-not-allowed border-cream-200 bg-cream-100 text-cocoa-400/50"
                            }`}
                          >
                            {thaiDate(d.date, menu.today)}
                            <span className="ml-1 font-normal opacity-75">
                              {openCount > 0 ? `(${openCount})` : "(เต็ม/ปิด)"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    {todaySlots.length === 0 ? (
                      <p className="rounded-xl bg-cream-100 p-3 text-center text-xs text-cocoa-400">วันนี้ยังไม่มีรอบส่ง ลองเลือกวันอื่นดูนะคะ</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {todaySlots.map((sl) => (
                          <button key={sl.id} disabled={!sl.open} onClick={() => setSlotId(sl.id)}
                            className={`rounded-2xl border-2 px-3.5 py-2 font-cute text-sm font-semibold transition ${slotId === sl.id ? "border-caramel-500 bg-caramel-500 text-white shadow-soft" : sl.open ? "border-cream-300 bg-white hover:border-caramel-400" : "border-cream-200 bg-cream-100 text-cocoa-400/60 line-through"}`}>
                            {sl.time} น.
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 3. Saved Profile Summary OR Full Editable Form */}
                  {hasSavedProfile && !editingProfile ? (
                    <div className="rounded-2xl border border-cream-300 bg-cream-50/70 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1 text-sm">
                          <div className="flex items-center gap-2 font-cute text-base font-bold text-cocoa-800">
                            <User className="h-4 w-4 text-caramel-500" />
                            <span>ใช้ข้อมูลเดิมที่บันทึกไว้</span>
                          </div>
                          <div className="text-cocoa-700">
                            <b>{nickname}</b> · {phone}{contact ? ` · ${contactType}: ${contact}` : ""}
                          </div>
                          <div className="text-cocoa-600">
                            {dormName} · จุดนัดรับ: {spot} (ปักหมุดแล้ว)
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setEditingProfile(true)}
                          className="btn-soft btn-sm shrink-0"
                        >
                          <Edit3 className="h-3.5 w-3.5" /> แก้ไข
                        </button>
                      </div>
                      <div className="mt-3">
                        <input
                          className="field !py-2 text-xs"
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          placeholder="หมายเหตุถึงร้านรอบนี้ (ไม่บังคับ เช่น แยกกราโนล่า)"
                          maxLength={300}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4 rounded-2xl border border-cream-300/80 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="flex items-center gap-2 font-cute text-base font-semibold text-cocoa-800">
                          <MapPin className="h-4 w-4 text-caramel-500" /> ข้อมูลผู้รับ & ที่อยู่จัดส่ง
                        </h3>
                        {hasSavedProfile && (
                          <button type="button" onClick={() => setEditingProfile(false)} className="text-xs font-semibold text-caramel-600 hover:underline">
                            พับเก็บ
                          </button>
                        )}
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div><label className="label">ชื่อเล่น *</label><input className="field" value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="เช่น มิ้นท์" maxLength={40} /></div>
                        <div><label className="label">เบอร์โทร *</label><input className="field" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="08x-xxx-xxxx" maxLength={14} /></div>
                        <div className="sm:col-span-2">
                          <label className="label">ช่องทางติดต่อ (ไม่บังคับ)</label>
                          <div className="flex gap-2">
                            <select className="field !w-24" value={contactType} onChange={(e) => setContactType(e.target.value as "IG" | "Line")}><option>IG</option><option>Line</option></select>
                            <input className="field" value={contact} onChange={(e) => setContact(e.target.value)} placeholder={contactType === "IG" ? "@username" : "Line ID"} maxLength={60} />
                          </div>
                        </div>
                        <div>
                          <label className="label">เลือกหอพัก</label>
                          <select className="field" value={dormPick} onChange={(e) => onPickDorm(e.target.value)}>
                            <option value="">— เลือกหอ หรือพิมพ์เอง —</option>
                            {s.dorms.map((d) => <option key={d.name} value={d.name}>{d.name}</option>)}
                          </select>
                        </div>
                        <div><label className="label">ชื่อหอ/สถานที่ *</label><input className="field" value={dormName} onChange={(e) => { setDormName(e.target.value); setDormPick(""); }} placeholder="เช่น หอพักสุขสบาย" maxLength={80} /></div>
                        <div className="sm:col-span-2"><label className="label">จุดนัดรับ / เลขห้อง *</label><input className="field" value={spot} onChange={(e) => setSpot(e.target.value)} placeholder="เช่น ล็อบบี้ ชั้น 1 / ห้อง 305" maxLength={80} /></div>
                      </div>

                      <div>
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                          <label className="label !mb-0">ปักหมุดบนแผนที่ *</label>
                          <button type="button" onClick={useMyLocation} className="btn-soft btn-sm">
                            <LocateFixed className="h-3.5 w-3.5" /> ใช้ตำแหน่งฉัน
                          </button>
                        </div>
                        <MapPicker
                          heightClass="h-[230px] sm:h-[260px]"
                          center={pin ?? shop ?? { lat: 13.7563, lng: 100.5018 }}
                          value={pin} onChange={setPin} flyTo={fly}
                          circle={shop ? { ...shop, radiusKm: s.radius_km } : null}
                          shopPin={shop}
                          markers={s.dorms}
                          googleMapsKey={s.google_maps_key}
                        />
                        {geoMsg && <p className="mt-1.5 text-xs text-berry-700">{geoMsg}</p>}
                        <p className={`mt-1.5 text-xs ${outOfArea ? "font-semibold text-berry-700" : "text-cocoa-400"}`}>
                          {pin
                            ? outOfArea
                              ? `ตำแหน่งนี้ห่างร้าน ${distKm!.toFixed(1)} กม. อยู่นอกพื้นที่จัดส่ง (ส่งได้ ${s.radius_km} กม.)`
                              : `ปักหมุดแล้ว${distKm !== null ? ` · ห่างร้าน ${distKm.toFixed(1)} กม.` : ""}`
                            : "ค้นหาชื่อหอ หรือแตะบนแผนที่เพื่อปักหมุด"}
                        </p>
                      </div>

                      <div>
                        <label className="label">หมายเหตุถึงร้าน (ไม่บังคับ)</label>
                        <input className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="เช่น แพ้ถั่ว / แยกกราโนล่า" maxLength={300} />
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Sticky Modal Footer */}
            {cart.length > 0 && (
              <div className="border-t border-cream-200 bg-cream-50 px-5 py-4">
                {err && <p className="mb-2.5 rounded-xl bg-berry-50 px-3 py-2 text-xs font-medium text-berry-700">{err}</p>}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs text-cocoa-400">ยอดชำระ ({cartCups} ถ้วย · ส่งฟรี)</div>
                    <div className="font-cute text-2xl font-bold text-caramel-600">{money(cartTotal)}</div>
                  </div>
                  <button onClick={submit} disabled={submitting || closed} className="btn-primary flex-1 !py-3 !text-base sm:flex-none sm:!px-7">
                    {submitting ? "กำลังสร้างออเดอร์…" : "ไปจ่ายเงิน (QR พร้อมเพย์)"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="shrink-0 text-cocoa-400">{k}</span>
      <span className="text-right font-medium text-cocoa-700">{v}</span>
    </div>
  );
}

function summarizeFruits(ids: number[], byId: Map<number, Item>) {
  const m = new Map<number, number>();
  ids.forEach((i) => m.set(i, (m.get(i) ?? 0) + 1));
  return "ผลไม้: " + [...m].map(([id, n]) => `${byId.get(id)?.name ?? "?"}${n > 1 ? ` ×${n}` : ""}`).join(", ");
}
