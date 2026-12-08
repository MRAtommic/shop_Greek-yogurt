"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  assetPath,
  haversineKm,
  money,
  thaiDate,
  type CupInput,
  type Dorm,
  type Item,
} from "@/lib/shared";
import { clientApi } from "@/lib/clientApi";
import type { LatLng } from "@/components/MapPicker";

const MapPicker = dynamic(() => import("@/components/MapPicker"), {
  ssr: false,
  loading: () => <div className="h-[320px] animate-pulse rounded-2xl bg-cream-200" />,
});

type MenuData = {
  settings: {
    shop_name: string; shop_handle: string; shop_tagline: string; announcement: string;
    shop_open: boolean; closed_message: string; promptpay_name: string;
    lat: number; lng: number; radius_km: number; dorms: Dorm[]; fruits_per_cup: number;
  };
  items: Item[];
  dates: { date: string; slots: { id: number; time: string; open: boolean }[] }[];
  today: string;
};

const CART_KEY = "yg_cart_v1";
const PROFILE_KEY = "yg_profile_v1";
const LAST_ORDER_KEY = "yg_last_order_v1";

export default function Storefront() {
  const router = useRouter();
  const [menu, setMenu] = useState<MenuData | null>(null);
  const [loadErr, setLoadErr] = useState("");

  // builder
  const [sizeId, setSizeId] = useState<number | null>(null);
  const [fruitCount, setFruitCount] = useState<Record<number, number>>({});
  const [dup, setDup] = useState(false);
  const [granolaId, setGranolaId] = useState<number | null>(null);
  const [addonOn, setAddonOn] = useState<Record<number, { pick?: number }>>({});
  const [qty, setQty] = useState(1);
  const [builderMsg, setBuilderMsg] = useState("");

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
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");
  const [geoMsg, setGeoMsg] = useState("");
  const [trackOpen, setTrackOpen] = useState(false);
  const [trackCode, setTrackCode] = useState("");
  const [lastOrder, setLastOrder] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await clientApi<MenuData>("/api/menu");
      if (!r.ok) throw new Error();
      const d = r.data;
      setMenu(d);
      setDateSel((cur) => cur || d.today);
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

  useEffect(() => {
    try {
      const c = localStorage.getItem(CART_KEY);
      if (c) setCart(JSON.parse(c));
      const p = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? "null");
      if (p) {
        setNickname(p.nickname ?? ""); setPhone(p.phone ?? "");
        setContactType(p.contactType ?? "IG"); setContact(p.contact ?? "");
        setDormName(p.dormName ?? ""); setSpot(p.spot ?? "");
        if (p.pin) setPin(p.pin);
      }
      const last = localStorage.getItem(LAST_ORDER_KEY);
      if (last) setLastOrder(last);
    } catch { /* ignore */ }
  }, []);
  useEffect(() => { localStorage.setItem(CART_KEY, JSON.stringify(cart)); }, [cart]);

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
    if (!v) setFruitCount({}); // switching back to unique-only: restart picking
  }

  function addToCart() {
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
    setTimeout(() => document.getElementById("cart")?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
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

  async function submit() {
    setErr("");
    if (!menu) return;
    if (!cart.length) return setErr("ตะกร้ายังว่างอยู่นะคะ");
    if (!slotId) return setErr("เลือกรอบจัดส่งก่อนนะคะ");
    if (!nickname.trim()) return setErr("กรอกชื่อเล่นด้วยนะคะ");
    if (!/^0\d{8,9}$/.test(phone.replace(/[\s-]/g, ""))) return setErr("เบอร์โทรไม่ถูกต้อง (เช่น 0812345678)");
    if (!dormName.trim()) return setErr("ระบุชื่อหอพัก/สถานที่ด้วยนะคะ");
    if (!spot.trim()) return setErr("ระบุจุดนัดรับ/เลขห้องด้วยนะคะ");
    if (!pin) return setErr("ปักหมุดที่อยู่จัดส่งบนแผนที่ด้วยนะคะ 📍");
    if (outOfArea) return setErr("ตำแหน่งนี้อยู่นอกพื้นที่จัดส่งค่ะ");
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
      localStorage.setItem(PROFILE_KEY, JSON.stringify({ nickname, phone, contactType, contact, dormName, spot, pin }));
      localStorage.setItem(LAST_ORDER_KEY, r.data.code);
      setCart([]);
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
      <div className="flex min-h-screen items-center justify-center bg-grid">
        <div className="font-cute text-lg text-caramel-600">กำลังเตรียมเมนู…</div>
      </div>
    );

  const s = menu.settings;
  const closed = !s.shop_open;

  return (
    <div className="bg-grid min-h-screen pb-28">
      {/* top bar */}
      <header className="sticky top-0 z-30 border-b border-cream-300/70 bg-cream-100/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <a href="#" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-caramel-500 text-lg shadow-soft">🥣</span>
            <span className="font-cute text-lg font-bold leading-none text-cocoa-800">
              {s.shop_name}
              <span className="block text-[10px] font-medium tracking-wide text-cocoa-400">{s.shop_handle}</span>
            </span>
          </a>
          <nav className="flex items-center gap-1.5 text-sm font-medium text-cocoa-500">
            <a href="#build" className="hidden rounded-full px-3 py-1.5 hover:bg-cream-200 sm:inline-block">สั่งเลย</a>
            <button onClick={() => setTrackOpen((v) => !v)} className="rounded-full px-3 py-1.5 hover:bg-cream-200">เช็กออเดอร์</button>
            <a href="#cart" className="relative rounded-full bg-white px-3.5 py-1.5 shadow-soft hover:bg-cream-50">
              ตะกร้า
              {cartCups > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-caramel-500 px-1 text-[11px] font-bold text-white">
                  {cartCups}
                </span>
              )}
            </a>
          </nav>
        </div>
      </header>

      {trackOpen && (
        <div className="border-b border-cream-300 bg-white/95 px-4 py-3 shadow-soft">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const c = trackCode.trim().toUpperCase();
              if (c) router.push(`/order?code=${c}`);
            }}
            className="mx-auto flex max-w-5xl flex-wrap items-center justify-end gap-2"
          >
            {lastOrder && (
              <Link href={`/order?code=${lastOrder}`} className="rounded-full bg-honey-50 px-3 py-1.5 text-xs font-semibold text-honey-600 hover:bg-honey-100">
                ออเดอร์ล่าสุด: {lastOrder} →
              </Link>
            )}
            <input
              className="field !w-48 !py-1.5 text-xs uppercase"
              value={trackCode}
              onChange={(e) => setTrackCode(e.target.value)}
              placeholder="กรอกเลขออเดอร์ (เช่น YG...)"
            />
            <button className="btn-primary btn-sm" disabled={!trackCode.trim()}>เช็กสถานะ</button>
          </form>
        </div>
      )}

      {/* hero */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full bg-honey-100/80" />
        <div className="pointer-events-none absolute -right-10 top-24 h-40 w-40 rounded-full bg-caramel-100/70" />
        <div className="relative mx-auto grid max-w-5xl items-center gap-8 px-4 pb-10 pt-10 md:grid-cols-2 md:pt-14">
          <div>
            <span className="sticker mb-4">🐝 ส่งฟรีทุกหอ</span>
            <h1 className="font-cute text-5xl font-bold leading-[1.1] text-cocoa-800 md:text-6xl">
              {s.shop_name}
            </h1>
            <p className="mt-1 inline-block rounded-full bg-caramel-500 px-4 py-1 font-cute text-base font-semibold text-white">
              {s.shop_tagline}
            </p>
            <p className="mt-5 max-w-md text-[15px] leading-relaxed text-cocoa-500">
              เลือกผลไม้ได้ {need} อย่าง กราโนล่า 1 อย่าง ทำสดใหม่ทุกถ้วย
              แล้วเลือกรอบส่งที่สะดวกได้เลย — แถมน้ำผึ้งให้ทุกออเดอร์ 🍯
            </p>
            {s.announcement && (
              <div className="mt-5 rounded-2xl border-2 border-dashed border-honey-400/70 bg-honey-50 px-4 py-3 text-sm font-medium text-honey-600">
                📣 {s.announcement}
              </div>
            )}
            <a href="#build" className="btn-primary mt-6 !px-7 !py-3 !text-base">เริ่มสั่งกรีกโยเกิร์ต</a>
          </div>
          <div className="relative">
            <div className="overflow-hidden rounded-[2.2rem] border-4 border-white shadow-float md:rotate-2">
              <Image src={assetPath("/images/hero-bowls.jpg")} alt="กรีกโยเกิร์ตโฮมเมด" width={376} height={230} priority className="h-auto w-full" />
            </div>
          </div>
        </div>
      </section>

      {closed && (
        <div className="mx-auto max-w-5xl px-4">
          <div className="rounded-3xl bg-berry-50 p-5 text-center font-medium text-berry-700">😴 {s.closed_message}</div>
        </div>
      )}

      {/* builder */}
      <section id="build" className="mx-auto max-w-5xl scroll-mt-20 px-4 pt-6">
        <div className="mb-5 flex items-end justify-between">
          <h2 className="font-cute text-3xl font-bold text-cocoa-800">ทำถ้วยของคุณ</h2>
          <span className="hidden text-sm text-cocoa-400 sm:block">4 ขั้นตอนง่ายๆ</span>
        </div>

        <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
          <div className="space-y-5">
            {/* step 1 */}
            <div className="card p-5">
              <div className="mb-4 flex items-center gap-2"><span className="step-tag">STEP 1</span><h3 className="font-cute text-lg font-semibold">เลือกไซส์</h3></div>
              <div className="grid grid-cols-2 gap-3">
                {sizes.map((z) => {
                  const on = sizeId === z.id;
                  return (
                    <button key={z.id} disabled={!z.available} onClick={() => setSizeId(z.id)}
                      className={`relative overflow-hidden rounded-2xl border-2 p-3 text-left transition active:scale-[0.98] ${on ? "border-caramel-500 bg-caramel-50" : "border-cream-300 bg-cream-50 hover:border-caramel-400/60"} ${!z.available ? "opacity-50" : ""}`}>
                      {z.image && <Image src={assetPath(z.image)} alt={z.name} width={96} height={98} className="mx-auto mb-2 h-24 w-24 rounded-xl object-cover" />}
                      <div className="font-cute text-lg font-bold">{z.name}</div>
                      <div className="text-xs text-cocoa-400">กรีก {z.grams} กรัม</div>
                      <div className="mt-1 font-cute text-xl font-bold text-caramel-600">{z.price}฿</div>
                      {on && <span className="pop absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-caramel-500 text-xs text-white">✓</span>}
                      {!z.available && <span className="absolute left-2 top-2 rounded-full bg-berry-600 px-2 py-0.5 text-[10px] font-bold text-white">หมด</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* step 2 */}
            <div className="card p-5">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2"><span className="step-tag">STEP 2</span><h3 className="font-cute text-lg font-semibold">ผลไม้ (เลือก {need} อย่าง)</h3></div>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${picked === need ? "bg-sage-100 text-sage-700" : "bg-cream-200 text-cocoa-500"}`}>{picked}/{need}</span>
              </div>
              <label className="mb-4 mt-2 flex cursor-pointer items-center gap-2 text-sm text-cocoa-500">
                <input type="checkbox" checked={dup} onChange={(e) => toggleDup(e.target.checked)} className="h-4 w-4 accent-caramel-500" />
                อยากเลือกผลไม้ชนิดเดียวกันซ้ำได้ (เช่น สตรอว์เบอร์รี่ ×2)
              </label>
              <div className="flex flex-wrap gap-2.5">
                {fruits.map((f) => {
                  const n = fruitCount[f.id] ?? 0;
                  const full = picked >= need && n === 0;
                  return (
                    <div key={f.id} className="relative">
                      <button disabled={!f.available || (full && !dup) || (dup && picked >= need)} onClick={() => tapFruit(f.id)}
                        className={`chip ${n > 0 ? "chip-on" : ""} ${(!f.available) ? "line-through opacity-40" : ""} ${full ? "opacity-40" : ""}`}>
                        <span className="text-lg leading-none">{f.emoji}</span>{f.name}
                        {!f.available && <span className="text-[10px] font-bold text-berry-600 no-underline">หมด</span>}
                        {n > 0 && dup && <span className="ml-0.5 rounded-full bg-caramel-500 px-1.5 text-xs text-white">×{n}</span>}
                      </button>
                      {n > 0 && dup && (
                        <button onClick={() => minusFruit(f.id)} aria-label={`ลด ${f.name}`}
                          className="absolute -right-1.5 -top-2 flex h-5 w-5 items-center justify-center rounded-full border border-caramel-500 bg-white text-xs font-bold text-caramel-600">−</button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* step 3 */}
            <div className="card p-5">
              <div className="mb-4 flex items-center gap-2"><span className="step-tag">STEP 3</span><h3 className="font-cute text-lg font-semibold">กราโนล่า (เลือก 1 อย่าง)</h3></div>
              <div className="grid grid-cols-2 gap-3">
                {granolas.map((g) => {
                  const on = granolaId === g.id;
                  return (
                    <button key={g.id} disabled={!g.available} onClick={() => setGranolaId(g.id)}
                      className={`relative flex items-center gap-3 rounded-2xl border-2 p-3 text-left transition active:scale-[0.98] ${on ? "border-caramel-500 bg-caramel-50" : "border-cream-300 bg-cream-50 hover:border-caramel-400/60"} ${!g.available ? "opacity-50" : ""}`}>
                      {g.image && <Image src={assetPath(g.image)} alt={g.name} width={56} height={56} className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-white" />}
                      <span className="font-cute font-semibold leading-tight">{g.name}{!g.available && <span className="ml-1 text-[10px] text-berry-600">(หมด)</span>}</span>
                      {on && <span className="pop absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-caramel-500 text-[10px] text-white">✓</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* step 4 */}
            {addons.length > 0 && (
              <div className="card p-5">
                <div className="mb-4 flex items-center gap-2"><span className="step-tag !bg-honey-500">เพิ่มเติม</span><h3 className="font-cute text-lg font-semibold">Add-on (ไม่บังคับ)</h3></div>
                <div className="space-y-3">
                  {addons.map((a) => {
                    const on = !!addonOn[a.id];
                    const options = a.pick_from ? items.filter((i) => i.kind === a.pick_from) : [];
                    return (
                      <div key={a.id} className={`rounded-2xl border-2 p-3 transition ${on ? "border-honey-400 bg-honey-50" : "border-cream-300 bg-cream-50"} ${!a.available ? "opacity-50" : ""}`}>
                        <label className="flex cursor-pointer items-center justify-between gap-3">
                          <span className="flex items-center gap-2 font-medium">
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
                                className={`chip ${addonOn[a.id]?.pick === o.id ? "chip-on" : ""} ${!o.available ? "opacity-40" : ""}`}>{o.emoji} {o.name}</button>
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

          {/* summary column */}
          <aside className="lg:sticky lg:top-20 lg:self-start">
            <div className="card overflow-hidden">
              <div className="bg-caramel-500 px-5 py-3 font-cute text-lg font-semibold text-white">ถ้วยที่กำลังทำ</div>
              <div className="space-y-3 p-5 text-sm">
                <Row k="ไซส์" v={sizeId ? `${byId.get(sizeId)?.name}` : "—"} />
                <Row k="ผลไม้" v={picked ? Object.entries(fruitCount).map(([id, n]) => `${byId.get(Number(id))?.name}${n > 1 ? ` ×${n}` : ""}`).join(", ") : "—"} />
                <Row k="กราโนล่า" v={granolaId ? byId.get(granolaId)?.name ?? "—" : "—"} />
                {Object.keys(addonOn).length > 0 && (
                  <Row k="Add-on" v={Object.entries(addonOn).map(([id, v]) => `${byId.get(Number(id))?.name}${v.pick ? ` (${byId.get(v.pick)?.name})` : ""}`).join(", ")} />
                )}
                <Row k="ของแถม" v="น้ำผึ้ง 1 กระปุก 🍯" />
                <div className="flex items-center justify-between border-t border-dashed border-cream-300 pt-3">
                  <span className="text-cocoa-500">จำนวน</span>
                  <div className="flex items-center gap-2">
                    <button className="h-8 w-8 rounded-full border border-cream-300 bg-white font-bold" onClick={() => setQty((q) => Math.max(1, q - 1))}>−</button>
                    <span className="w-6 text-center font-bold">{qty}</span>
                    <button className="h-8 w-8 rounded-full border border-cream-300 bg-white font-bold" onClick={() => setQty((q) => Math.min(20, q + 1))}>+</button>
                  </div>
                </div>
                <div className="flex items-end justify-between">
                  <span className="text-cocoa-500">รวมถ้วยนี้</span>
                  <span className="font-cute text-3xl font-bold text-caramel-600">{money(builderUnit * qty)}</span>
                </div>
                {builderMsg && <p className="rounded-xl bg-berry-50 px-3 py-2 text-xs font-medium text-berry-700">{builderMsg}</p>}
                <button onClick={addToCart} disabled={closed} className="btn-primary w-full !py-3">+ ใส่ตะกร้า</button>
              </div>
            </div>
          </aside>
        </div>
      </section>

      {/* cart + checkout */}
      <section id="cart" className="mx-auto max-w-5xl scroll-mt-20 px-4 pt-12">
        <h2 className="mb-5 font-cute text-3xl font-bold text-cocoa-800">ตะกร้า & ที่อยู่จัดส่ง</h2>

        {cart.length === 0 ? (
          <div className="card p-10 text-center text-cocoa-400">
            <div className="mb-2 text-4xl">🛒</div>ตะกร้ายังว่างอยู่ — เลือกเมนูด้านบนได้เลยค่ะ
          </div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
            <div className="space-y-5">
              <div className="card divide-y divide-dashed divide-cream-300 p-2">
                {cart.map((c, i) => (
                  <div key={i} className="flex items-start justify-between gap-3 p-3">
                    <div className="text-sm">
                      <div className="font-cute font-semibold">{byId.get(c.sizeId)?.name} × {c.qty}</div>
                      <div className="text-cocoa-500">{summarizeFruits(c.fruits, byId)}</div>
                      <div className="text-cocoa-500">กราโนล่า: {byId.get(c.granolaId)?.name}</div>
                      {c.addons.map((a) => (
                        <div key={a.id} className="text-honey-600">+ {byId.get(a.id)?.name}{a.pick ? ` (${byId.get(a.pick)?.name})` : ""}</div>
                      ))}
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="font-cute text-lg font-bold">{money(unitPrice(c) * c.qty)}</div>
                      <button onClick={() => setCart((x) => x.filter((_, j) => j !== i))} className="text-xs text-berry-600 hover:underline">ลบ</button>
                    </div>
                  </div>
                ))}
              </div>

              {/* slot */}
              <div className="card p-5">
                <h3 className="mb-1 font-cute text-lg font-semibold">🕒 เลือกรอบจัดส่ง</h3>
                <p className="mb-4 text-xs text-cocoa-400">ร้านส่งเป็นรอบๆ ตามเวลาด้านล่างนะคะ</p>
                <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
                  {menu.dates.map((d) => (
                    <button key={d.date} onClick={() => { setDateSel(d.date); setSlotId(null); }}
                      className={`shrink-0 rounded-2xl border-2 px-3.5 py-2 text-sm font-medium ${dateSel === d.date ? "border-caramel-500 bg-caramel-50 text-caramel-700" : "border-cream-300 bg-white text-cocoa-500"}`}>
                      {thaiDate(d.date, menu.today)}
                    </button>
                  ))}
                </div>
                {todaySlots.length === 0 ? (
                  <p className="rounded-2xl bg-cream-100 p-4 text-center text-sm text-cocoa-400">วันนี้ยังไม่มีรอบส่ง ลองเลือกวันอื่นดูนะคะ</p>
                ) : (
                  <div className="flex flex-wrap gap-2.5">
                    {todaySlots.map((sl) => (
                      <button key={sl.id} disabled={!sl.open} onClick={() => setSlotId(sl.id)}
                        className={`rounded-2xl border-2 px-4 py-2.5 font-cute text-base font-semibold transition ${slotId === sl.id ? "border-caramel-500 bg-caramel-500 text-white shadow-soft" : sl.open ? "border-cream-300 bg-white hover:border-caramel-400" : "border-cream-200 bg-cream-100 text-cocoa-400/60 line-through"}`}>
                        {sl.time} น.
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* customer */}
              <div className="card p-5">
                <h3 className="mb-4 font-cute text-lg font-semibold">🙋 ข้อมูลผู้รับ</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div><label className="label">ชื่อเล่น *</label><input className="field" value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="เช่น มิ้นท์" maxLength={40} /></div>
                  <div><label className="label">เบอร์โทร (ให้ไรเดอร์โทรแจ้งตอนถึง) *</label><input className="field" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="08x-xxx-xxxx" maxLength={14} /></div>
                  <div className="sm:col-span-2">
                    <label className="label">ช่องทางติดต่อ (ไม่บังคับ)</label>
                    <div className="flex gap-2">
                      <select className="field !w-28" value={contactType} onChange={(e) => setContactType(e.target.value as "IG" | "Line")}><option>IG</option><option>Line</option></select>
                      <input className="field" value={contact} onChange={(e) => setContact(e.target.value)} placeholder={contactType === "IG" ? "@username" : "Line ID"} maxLength={60} />
                    </div>
                  </div>
                </div>
              </div>

              {/* address + map */}
              <div className="card p-5">
                <h3 className="mb-4 font-cute text-lg font-semibold">📍 ที่อยู่จัดส่ง</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="label">เลือกหอพัก</label>
                    <select className="field" value={dormPick} onChange={(e) => onPickDorm(e.target.value)}>
                      <option value="">— เลือกจากรายการ หรือพิมพ์เองด้านล่าง —</option>
                      {s.dorms.map((d) => <option key={d.name} value={d.name}>{d.name}</option>)}
                    </select>
                  </div>
                  <div><label className="label">ชื่อหอ/สถานที่ *</label><input className="field" value={dormName} onChange={(e) => { setDormName(e.target.value); setDormPick(""); }} placeholder="เช่น หอพักสุขสบาย" maxLength={80} /></div>
                  <div className="sm:col-span-2"><label className="label">จุดนัดรับ / เลขห้อง *</label><input className="field" value={spot} onChange={(e) => setSpot(e.target.value)} placeholder="เช่น ล็อบบี้ ชั้น 1 / ห้อง 305" maxLength={80} /></div>
                </div>
                <div className="mb-2 mt-4 flex flex-wrap items-center justify-between gap-2">
                  <label className="label !mb-0">ปักหมุดบนแผนที่ * <span className="font-normal text-cocoa-400">(แตะแผนที่ หรือลากหมุดได้)</span></label>
                  <button type="button" onClick={useMyLocation} className="btn-soft btn-sm">🎯 ใช้ตำแหน่งฉัน</button>
                </div>
                <MapPicker
                  center={pin ?? shop ?? { lat: 13.7563, lng: 100.5018 }}
                  value={pin} onChange={setPin} flyTo={fly}
                  circle={shop ? { ...shop, radiusKm: s.radius_km } : null}
                  shopPin={shop}
                  markers={s.dorms}
                />
                {geoMsg && <p className="mt-2 text-xs text-berry-700">{geoMsg}</p>}
                <p className={`mt-2 text-xs ${outOfArea ? "font-semibold text-berry-700" : "text-cocoa-400"}`}>
                  {pin
                    ? outOfArea
                      ? `⚠️ ตำแหน่งนี้ห่างร้าน ${distKm!.toFixed(1)} กม. อยู่นอกพื้นที่จัดส่ง (ส่งได้ ${s.radius_km} กม.)`
                      : `✅ ปักหมุดแล้ว${distKm !== null ? ` · ห่างร้านประมาณ ${distKm.toFixed(1)} กม.` : ""}`
                    : "ยังไม่ได้ปักหมุด — แตะบนแผนที่ที่จุดรับของได้เลยค่ะ"}
                </p>
                <div className="mt-4"><label className="label">หมายเหตุถึงร้าน (ไม่บังคับ)</label><textarea className="field" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="เช่น แพ้ถั่ว / ไม่เอากราโนล่าแยกถุง" maxLength={300} /></div>
              </div>
            </div>

            {/* total */}
            <aside className="lg:sticky lg:top-20 lg:self-start">
              <div className="card p-5">
                <h3 className="mb-3 font-cute text-lg font-semibold">สรุปยอด</h3>
                <div className="space-y-1.5 text-sm">
                  <Row k={`${cartCups} ถ้วย`} v={money(cartTotal)} />
                  <Row k="ค่าส่ง" v="ฟรี 🛵" />
                  <Row k="รอบส่ง" v={slotId ? `${thaiDate(dateSel, menu.today)} ${todaySlots.find((x) => x.id === slotId)?.time ?? ""} น.` : "ยังไม่เลือก"} />
                </div>
                <div className="my-4 flex items-end justify-between border-t border-dashed border-cream-300 pt-4">
                  <span className="text-cocoa-500">ยอดชำระ</span>
                  <span className="font-cute text-4xl font-bold text-caramel-600">{money(cartTotal)}</span>
                </div>
                {err && <p className="mb-3 rounded-xl bg-berry-50 px-3 py-2 text-xs font-medium text-berry-700">{err}</p>}
                <button onClick={submit} disabled={submitting || closed} className="btn-primary w-full !py-3 !text-base">
                  {submitting ? "กำลังสร้างออเดอร์…" : "ไปจ่ายเงิน (QR พร้อมเพย์)"}
                </button>
                <p className="mt-3 text-center text-xs text-cocoa-400">โอนแล้วแนบสลิปในหน้าถัดไปได้เลยค่ะ</p>
              </div>
            </aside>
          </div>
        )}
      </section>

      <footer className="mx-auto mt-16 max-w-5xl px-4 text-center text-xs text-cocoa-400">
        <p className="font-cute text-sm font-semibold text-cocoa-500">{s.shop_name} · {s.shop_handle}</p>
        <p className="mt-1">ทำสดใหม่ ส่งเป็นรอบ · ทักถามได้ที่ IG {s.shop_handle}</p>
        <Link href="/admin" className="mt-4 inline-block opacity-40 hover:opacity-100">สำหรับร้านค้า</Link>
      </footer>

      {/* floating cart bar (mobile) */}
      {cartCups > 0 && (
        <a href="#cart" className="fixed inset-x-4 bottom-4 z-30 flex items-center justify-between rounded-full bg-cocoa-800 px-5 py-3 text-white shadow-float md:hidden">
          <span className="text-sm font-medium">🛒 {cartCups} ถ้วย</span>
          <span className="font-cute text-lg font-bold">{money(cartTotal)} · ดูตะกร้า →</span>
        </a>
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
