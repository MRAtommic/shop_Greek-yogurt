"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
import { addDays, thaiDate, type Dorm, type Item, type ItemKind } from "@/lib/shared";
import type { LatLng } from "@/components/MapPicker";
import { api } from "./api";

const MapPicker = dynamic(() => import("@/components/MapPicker"), { ssr: false, loading: () => <div className="h-[320px] animate-pulse rounded-2xl bg-cream-200" /> });

/* ============================ SLOTS ============================ */
type Slot = { id: number; date: string; time: string; open: number; is_demo: number; orders: number };

export function SlotsTab() {
  const [slots, setSlots] = useState<Slot[]>([]);
  const [today, setToday] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("18:00");
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const r = await api<{ slots: Slot[]; today: string }>("/api/admin/slots");
    if (r.ok) {
      setSlots(r.data.slots);
      setToday(r.data.today);
      setDate((d) => d || r.data.today);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const days = today ? Array.from({ length: 14 }, (_, i) => addDays(today, i)) : [];
  const mine = slots.filter((s) => s.date === date);

  async function add(times: string[]) {
    setMsg("");
    const r = await api("/api/admin/slots", "POST", { date, times });
    if (!r.ok) setMsg(r.data.error ?? "เพิ่มไม่ได้");
    load();
  }

  return (
    <div className="space-y-5">
      <p className="text-xs text-cocoa-400">ตั้งรอบส่งของแต่ละวันได้อิสระ — แต่ละวันไม่ต้องเหมือนกัน ปิดรอบที่ไม่ส่งได้ด้วยปุ่มสวิตช์ (ลูกค้าจะเห็นเฉพาะรอบที่เปิดและยังไม่ถึงเวลา)</p>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {days.map((d) => {
          const n = slots.filter((s) => s.date === d).length;
          return (
            <button key={d} onClick={() => setDate(d)} className={`shrink-0 rounded-2xl border-2 px-3.5 py-2 text-left text-sm ${date === d ? "border-caramel-500 bg-caramel-50 text-caramel-700" : "border-cream-300 bg-white text-cocoa-500"}`}>
              <div className="font-medium">{thaiDate(d, today)}</div>
              <div className="text-[11px] opacity-70">{n ? `${n} รอบ` : "ยังไม่มีรอบ"}</div>
            </button>
          );
        })}
      </div>

      <div className="card p-5">
        <h3 className="mb-3 font-cute text-lg font-semibold">รอบส่ง {date && thaiDate(date, today)}</h3>
        <div className="mb-4 flex flex-wrap gap-2.5">
          {mine.length === 0 && <p className="text-sm text-cocoa-400">ยังไม่มีรอบส่งในวันนี้</p>}
          {mine.map((s) => (
            <div key={s.id} className={`flex items-center gap-2.5 rounded-2xl border py-2 pl-4 pr-2.5 ${s.open ? "border-cream-300 bg-white" : "border-cream-200 bg-cream-100 opacity-65"}`}>
              <span className="font-cute text-lg font-bold text-cocoa-800">{s.time}</span>
              {s.orders > 0 && <span className="rounded-full bg-cream-200 px-2 py-0.5 text-xs font-bold text-cocoa-700">{s.orders}</span>}
              {s.is_demo ? <span className="text-[10px] text-cocoa-400">ตัวอย่าง</span> : null}
              <button onClick={async () => { await api("/api/admin/slots", "PUT", { id: s.id, open: !s.open }); load(); }}
                className={`rounded-full px-3 py-1 text-xs font-bold transition ${s.open ? "bg-sage-600 text-white" : "bg-cream-200 text-cocoa-500"}`}>{s.open ? "เปิด" : "ปิด"}</button>
              <button title="ลบรอบ" onClick={async () => {
                const r = await api("/api/admin/slots?id=" + s.id, "DELETE");
                if (!r.ok) alert(r.data.error); load();
              }} className="p-1 text-cocoa-400 hover:text-berry-600">
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-3 border-t border-dashed border-cream-300 pt-4">
          <div><label className="label">เพิ่มรอบเวลา</label><input type="time" className="field !w-36" value={time} onChange={(e) => setTime(e.target.value)} /></div>
          <button className="btn-primary" onClick={() => add([time])}>+ เพิ่มรอบ</button>
          <button className="btn-soft" onClick={async () => {
            const r = await api<{ copied: number }>("/api/admin/slots", "POST", { copyFrom: addDays(date, -1), copyTo: date });
            setMsg(r.ok ? `คัดลอก ${r.data.copied} รอบจากเมื่อวาน` : r.data.error ?? ""); load();
          }}>คัดลอกรอบจากวันก่อนหน้า</button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <span className="self-center text-xs text-cocoa-400">ทางลัด:</span>
          {["11:30", "12:30", "15:00", "17:00", "18:00", "19:30"].map((t) => (
            <button key={t} onClick={() => add([t])} className="chip !py-1 text-xs">{t}</button>
          ))}
        </div>
        {msg && <p className="mt-2 text-xs text-berry-700">{msg}</p>}
      </div>
    </div>
  );
}

/* ============================ MENU ============================ */
const KIND_META: { kind: ItemKind; title: string; hasPrice: boolean }[] = [
  { kind: "size", title: "ไซส์ & ราคา", hasPrice: true },
  { kind: "fruit", title: "ผลไม้", hasPrice: false },
  { kind: "granola", title: "กราโนล่า", hasPrice: false },
  { kind: "addon", title: "Add-on", hasPrice: true },
];

export function MenuTab() {
  const [items, setItems] = useState<Item[]>([]);
  const load = useCallback(async () => {
    const r = await api<{ items: Item[] }>("/api/admin/items");
    if (r.ok) setItems(r.data.items);
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-5">
      <p className="text-xs text-cocoa-400">กด &quot;พร้อมขาย / หมดชั่วคราว&quot; เพื่อปิดของที่หมดชั่วคราว (ลูกค้าจะกดเลือกไม่ได้ทันที) · แก้ชื่อหรือราคาแล้วคลิกออกเพื่อบันทึก</p>
      {KIND_META.map((k) => (
        <div key={k.kind} className="card p-5">
          <h3 className="mb-3 font-cute text-lg font-semibold">{k.title}</h3>
          <div className="space-y-2">
            {items.filter((i) => i.kind === k.kind).map((i) => <ItemRow key={i.id + ":" + i.name + i.price + i.available} item={i} showPrice={k.hasPrice} onDone={load} />)}
          </div>
          <NewItem kind={k.kind} showPrice={k.hasPrice} onDone={load} />
        </div>
      ))}
    </div>
  );
}

function ItemRow({ item, showPrice, onDone }: { item: Item; showPrice: boolean; onDone: () => void }) {
  const [name, setName] = useState(item.name);
  const [price, setPrice] = useState(String(item.price));
  const save = async (patch: Partial<Item> = {}) => {
    await api("/api/admin/items", "PUT", { id: item.id, name, price: Number(price) || 0, ...patch });
    onDone();
  };
  return (
    <div className={`flex flex-wrap items-center gap-2.5 rounded-2xl border p-2.5 ${item.available ? "border-cream-300 bg-white" : "border-berry-200/70 bg-berry-50/35"}`}>
      <input className="field !w-auto min-w-0 flex-1" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => save()} />
      {showPrice && (
        <div className="flex items-center gap-1"><input className="field !w-20 text-right" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ""))} onBlur={() => save()} /><span className="text-sm text-cocoa-400">฿</span></div>
      )}
      <button onClick={() => save({ available: item.available ? 0 : 1 })} className={`rounded-full border px-3.5 py-2 text-xs font-bold ${item.available ? "border-cream-300 bg-cream-50 text-cocoa-700" : "border-berry-100 bg-berry-50 text-berry-700"}`}>
        {item.available ? "พร้อมขาย" : "หมดชั่วคราว"}
      </button>
      <button onClick={async () => { if (confirm(`ลบ "${item.name}" ออกจากเมนู?`)) { await api("/api/admin/items?id=" + item.id, "DELETE"); onDone(); } }} className="p-1.5 text-cocoa-400 hover:text-berry-600">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

function NewItem({ kind, showPrice, onDone }: { kind: ItemKind; showPrice: boolean; onDone: () => void }) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [grams, setGrams] = useState("");
  const [pickFrom, setPickFrom] = useState("");
  return (
    <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-dashed border-cream-300 pt-4">
      <div className="min-w-40 flex-1"><label className="label">ชื่อใหม่</label><input className="field" value={name} onChange={(e) => setName(e.target.value)} /></div>
      {showPrice && <div><label className="label">ราคา</label><input className="field !w-24" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ""))} /></div>}
      {kind === "size" && <div><label className="label">กรีก (กรัม)</label><input className="field !w-24" inputMode="numeric" value={grams} onChange={(e) => setGrams(e.target.value.replace(/\D/g, ""))} /></div>}
      {kind === "addon" && (
        <div><label className="label">ให้ลูกค้าเลือกชนิด</label>
          <select className="field" value={pickFrom} onChange={(e) => setPickFrom(e.target.value)}><option value="">ไม่ต้องเลือก</option><option value="granola">เลือกกราโนล่า</option><option value="fruit">เลือกผลไม้</option></select></div>
      )}
      <button className="btn-primary" disabled={!name.trim()} onClick={async () => {
        await api("/api/admin/items", "POST", { kind, name, emoji: "", price: Number(price) || 0, grams: grams ? Number(grams) : null, pick_from: pickFrom || null });
        setName(""); setPrice(""); setGrams(""); setPickFrom(""); onDone();
      }}>+ เพิ่ม</button>
    </div>
  );
}

/* ============================ SETTINGS ============================ */
type S = Record<string, string>;

export function SettingsTab({ onSaved }: { onSaved: () => void }) {
  const [s, setS] = useState<S | null>(null);
  const [dorms, setDorms] = useState<Dorm[]>([]);
  const [pin, setPin] = useState<LatLng | null>(null);
  const [newPin, setNewPin] = useState("");
  const [dormName, setDormName] = useState("");
  const [msg, setMsg] = useState("");
  const [fly, setFly] = useState<{ lat: number; lng: number; n: number } | null>(null);

  useEffect(() => {
    api<{ settings: S }>("/api/admin/settings").then((r) => {
      if (r.ok) {
        setS(r.data.settings);
        try { setDorms(JSON.parse(r.data.settings.dorms)); } catch { setDorms([]); }
      }
    });
  }, []);
  if (!s) return <div className="p-10 text-center text-cocoa-400">กำลังโหลด…</div>;
  const set = (k: string, v: string) => setS((c) => ({ ...c!, [k]: v }));
  const center = { lat: Number(s.lat), lng: Number(s.lng) };

  async function save() {
    setMsg("");
    const r = await api("/api/admin/settings", "PUT", { ...s, dorms: JSON.stringify(dorms), new_pin: newPin || undefined });
    setMsg(r.ok ? "บันทึกแล้ว" : r.data.error ?? "บันทึกไม่สำเร็จ");
    if (r.ok) { setNewPin(""); onSaved(); }
  }

  return (
    <div className="space-y-5">
      <div className="card p-5">
        <h3 className="mb-4 font-cute text-lg font-semibold">ข้อมูลร้าน</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <F l="ชื่อร้าน" v={s.shop_name} on={(v) => set("shop_name", v)} />
          <F l="IG / แฮนเดิล" v={s.shop_handle} on={(v) => set("shop_handle", v)} />
          <F l="สโลแกน" v={s.shop_tagline} on={(v) => set("shop_tagline", v)} />
          <F l="ประกาศหน้าร้าน" v={s.announcement} on={(v) => set("announcement", v)} />
          <div className="sm:col-span-2"><F l="ข้อความตอนร้านปิด" v={s.closed_message} on={(v) => set("closed_message", v)} /></div>
          <F l="จำนวนผลไม้ต่อถ้วย" v={s.fruits_per_cup} on={(v) => set("fruits_per_cup", v.replace(/\D/g, ""))} />
          <F l="Google Maps API Key (ไม่บังคับ)" v={s.google_maps_key} on={(v) => set("google_maps_key", v.trim())} />
        </div>
      </div>

      <div className="card p-5">
        <h3 className="mb-1 font-cute text-lg font-semibold">พร้อมเพย์รับเงิน</h3>
        <p className="mb-4 text-xs text-cocoa-400">QR ที่ลูกค้าเห็นจะล็อกยอดตามออเดอร์ และโอนเข้าบัญชีนี้ — ตรวจเลขให้ถูกต้องก่อนเปิดขายนะคะ</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <F l="เบอร์พร้อมเพย์ (10 หลัก) หรือเลขบัตรประชาชน (13 หลัก)" v={s.promptpay_id} on={(v) => set("promptpay_id", v)} />
          <F l="ชื่อบัญชีที่แสดงให้ลูกค้า" v={s.promptpay_name} on={(v) => set("promptpay_name", v)} />
        </div>
      </div>

      <div className="card p-5">
        <h3 className="mb-1 font-cute text-lg font-semibold">พื้นที่จัดส่ง & หอพัก</h3>
        <p className="mb-3 text-xs text-cocoa-400">แตะแผนที่เพื่อเลือกจุด จากนั้นกดตั้งเป็นพิกัดร้าน หรือเพิ่มเป็นหอพักได้</p>
        <MapPicker center={center} value={pin} onChange={setPin} flyTo={fly}
          circle={{ ...center, radiusKm: Number(s.radius_km) }} shopPin={center} markers={dorms}
          googleMapsKey={s.google_maps_key} />
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <button className="btn-soft btn-sm" disabled={!pin} onClick={() => { set("lat", String(pin!.lat.toFixed(6))); set("lng", String(pin!.lng.toFixed(6))); }}>ตั้งจุดที่ปักเป็นพิกัดร้าน</button>
          <div className="flex items-center gap-2"><label className="label !mb-0">รัศมีส่ง (กม.)</label><input className="field !w-24" value={s.radius_km} onChange={(e) => set("radius_km", e.target.value.replace(/[^\d.]/g, ""))} /><span className="text-xs text-cocoa-400">0 = ไม่จำกัด</span></div>
        </div>
        <div className="mt-5 border-t border-dashed border-cream-300 pt-4">
          <h4 className="mb-2 font-cute font-semibold">รายชื่อหอพัก</h4>
          <div className="mb-3 space-y-2">
            {dorms.length === 0 && <p className="text-sm text-cocoa-400">ยังไม่มีหอพัก</p>}
            {dorms.map((d, i) => (
              <div key={i} className="flex items-center gap-2 rounded-2xl border border-cream-300 bg-cream-50 p-2">
                <input className="field !w-auto flex-1" value={d.name} onChange={(e) => setDorms((c) => c.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} />
                <button className="btn-soft btn-sm" onClick={() => setFly({ lat: d.lat, lng: d.lng, n: Date.now() })}>ดูบนแผนที่</button>
                <button className="px-2 text-berry-600" onClick={() => setDorms((c) => c.filter((_, j) => j !== i))}><X className="h-4 w-4" /></button>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-48 flex-1"><label className="label">ชื่อหอใหม่ (ปักหมุดบนแผนที่ก่อน)</label><input className="field" value={dormName} onChange={(e) => setDormName(e.target.value)} /></div>
            <button className="btn-primary" disabled={!pin || !dormName.trim()} onClick={() => { setDorms((c) => [...c, { name: dormName.trim(), lat: Number(pin!.lat.toFixed(6)), lng: Number(pin!.lng.toFixed(6)) }]); setDormName(""); }}>+ เพิ่มหอที่จุดนี้</button>
          </div>
        </div>
      </div>

      <div className="card p-5">
        <h3 className="mb-3 font-cute text-lg font-semibold">รหัสผ่านเข้าหลังบ้าน</h3>
        <div className="max-w-sm"><F l="ตั้งรหัสผ่านใหม่ (4-32 ตัวอักษรหรือตัวเลข, เว้นว่างถ้าไม่เปลี่ยน)" v={newPin} on={(v) => setNewPin(v.trim())} /></div>
      </div>

      <div className="sticky bottom-4 z-20 flex items-center justify-end gap-3">
        {msg && <span className="rounded-full bg-white px-4 py-2 text-sm font-medium shadow-card">{msg}</span>}
        <button className="btn-primary !px-8 !py-3 shadow-float" onClick={save}>บันทึกการตั้งค่า</button>
      </div>
    </div>
  );
}

function F({ l, v, on }: { l: string; v: string; on: (v: string) => void }) {
  return <div><label className="label">{l}</label><input className="field" value={v ?? ""} onChange={(e) => on(e.target.value)} /></div>;
}
