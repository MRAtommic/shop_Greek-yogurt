"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { OrderRow } from "@/lib/shared";
import { CLOUD_SYNCED } from "@/lib/clientApi";
import { api, beep } from "./api";
import QueueTab from "./QueueTab";
import PrepTab from "./PrepTab";
import DashboardTab, { HistoryTab } from "./DashboardTab";
import { MenuTab, SettingsTab, SlotsTab } from "./ManageTabs";

type Tab = "queue" | "prep" | "slots" | "menu" | "dash" | "history" | "settings";

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "queue", label: "คิวออเดอร์", icon: "📋" },
  { id: "prep", label: "เตรียมวัตถุดิบ", icon: "🧺" },
  { id: "slots", label: "รอบจัดส่ง", icon: "🕒" },
  { id: "menu", label: "เมนู & ของหมด", icon: "🍓" },
  { id: "dash", label: "สรุปยอดขาย", icon: "📊" },
  { id: "history", label: "ประวัติ", icon: "🗂" },
  { id: "settings", label: "ตั้งค่า", icon: "⚙️" },
];

export default function AdminApp() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [defaultPin, setDefaultPin] = useState(false);

  const check = useCallback(async () => {
    const r = await api<{ authed: boolean; defaultPin: boolean }>("/api/admin/session");
    setAuthed(!!r.data.authed);
    setDefaultPin(!!r.data.defaultPin);
  }, []);
  useEffect(() => { check(); }, [check]);

  if (authed === null) return <div className="flex min-h-screen items-center justify-center font-cute text-caramel-600">กำลังโหลด…</div>;
  if (!authed) return <Login onDone={check} />;
  return <Panel defaultPin={defaultPin} onLogout={async () => { await api("/api/admin/session", "DELETE"); setAuthed(false); }} />;
}

function Login({ onDone }: { onDone: () => void }) {
  const [pin, setPin] = useState("");
  const [err, setErr] = useState("");
  async function go(e: React.FormEvent) {
    e.preventDefault();
    const r = await api("/api/admin/session", "POST", { pin });
    if (r.ok) onDone(); else setErr(r.data.error ?? "เข้าสู่ระบบไม่สำเร็จ");
  }
  return (
    <div className="bg-grid flex min-h-screen items-center justify-center p-4">
      <form onSubmit={go} className="card w-full max-w-sm p-8 text-center">
        <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-caramel-500 text-2xl shadow-soft">🥣</span>
        <h1 className="font-cute text-2xl font-bold">หลังบ้านร้านกรีกโยเกิร์ต</h1>
        <p className="mb-5 mt-1 text-sm text-cocoa-400">ใส่ PIN เพื่อเข้าจัดการร้าน</p>
        <input autoFocus type="password" inputMode="numeric" className="field text-center text-2xl tracking-[0.5em]" value={pin} onChange={(e) => { setPin(e.target.value); setErr(""); }} placeholder="••••" />
        {err && <p className="mt-3 rounded-xl bg-berry-50 px-3 py-2 text-xs font-medium text-berry-700">{err}</p>}
        <button className="btn-primary mt-4 w-full !py-3" disabled={!pin}>เข้าสู่ระบบ</button>
        <Link href="/" className="mt-4 inline-block text-xs text-cocoa-400 hover:underline">← กลับหน้าร้าน</Link>
      </form>
    </div>
  );
}

function Panel({ onLogout, defaultPin }: { onLogout: () => void; defaultPin: boolean }) {
  const [tab, setTab] = useState<Tab>("queue");
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [offset, setOffset] = useState(0);
  const [shopOpen, setShopOpen] = useState(true);
  const [sound, setSound] = useState(true);
  const [toast, setToast] = useState("");
  const known = useRef<Set<string> | null>(null);
  const soundRef = useRef(true);
  soundRef.current = sound;

  useEffect(() => { setSound(localStorage.getItem("yg_sound") !== "0"); }, []);

  const load = useCallback(async () => {
    const r = await api<{ orders: OrderRow[]; now: number; shopOpen: boolean }>("/api/admin/orders?scope=active");
    if (r.status === 401) return location.reload();
    if (!r.ok) return;
    setOrders(r.data.orders);
    setOffset(r.data.now - Date.now());
    setShopOpen(r.data.shopOpen);
    const codes = new Set(r.data.orders.map((o) => o.code));
    if (known.current) {
      const fresh = r.data.orders.filter((o) => !known.current!.has(o.code));
      if (fresh.length) {
        if (soundRef.current) beep();
        setToast(`🔔 ออเดอร์ใหม่ ${fresh.map((o) => o.nickname).join(", ")}`);
        setTimeout(() => setToast(""), 6000);
      }
    }
    known.current = codes;
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, [load]);

  async function toggleShop() {
    await api("/api/admin/settings", "PUT", { shop_open: !shopOpen });
    load();
  }

  const slipCount = orders.filter((o) => o.status === "slip_review").length;

  return (
    <div className="min-h-screen bg-cream-50">
      <header className="sticky top-0 z-30 border-b border-cream-300 bg-white/95 backdrop-blur-sm no-print">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-caramel-500 text-lg">🥣</span>
            <div className="font-cute font-bold leading-tight">หลังบ้าน<span className="block text-[11px] font-medium text-cocoa-400">กรีกโยเกิร์ต · yogreek._yogurt</span></div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => { const v = !sound; setSound(v); localStorage.setItem("yg_sound", v ? "1" : "0"); if (v) beep(); }} className="btn-soft btn-sm">{sound ? "🔔 เสียงเปิด" : "🔕 เสียงปิด"}</button>
            <button onClick={toggleShop} className={`btn-sm btn ${shopOpen ? "bg-sage-600 text-white" : "bg-berry-600 text-white"}`}>{shopOpen ? "🟢 ร้านเปิดรับออเดอร์" : "🔴 ร้านปิดอยู่"}</button>
            <Link href="/" target="_blank" className="btn-soft btn-sm">ดูหน้าร้าน ↗</Link>
            <button onClick={onLogout} className="btn-soft btn-sm">ออก</button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 pb-2">
          {TABS.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`relative shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${tab === t.id ? "bg-caramel-500 text-white shadow-soft" : "text-cocoa-500 hover:bg-cream-200"}`}>
              {t.icon} {t.label}
              {t.id === "queue" && slipCount > 0 && <span className="ml-1.5 rounded-full bg-honey-400 px-1.5 text-[11px] font-bold text-cocoa-900">{slipCount} สลิป</span>}
            </button>
          ))}
        </nav>
      </header>

      {toast && <div className="pop fixed left-1/2 top-24 z-50 -translate-x-1/2 rounded-full bg-cocoa-800 px-6 py-3 text-sm font-semibold text-white shadow-float">{toast}</div>}

      <main className="mx-auto max-w-7xl px-4 py-6">
        {!CLOUD_SYNCED && (
          <div className="mb-4 rounded-2xl border border-caramel-400/40 bg-caramel-50 px-4 py-3 text-xs text-cocoa-600">
            🌐 <b>โหมด Static (LocalStorage):</b> ตอนนี้เว็บกำลังทำงานบนเบราว์เซอร์เครื่องนี้ — ถ้าต้องการให้ลูกค้าสั่งจากมือถือแล้วออเดอร์เด้งเข้าหลังบ้านข้ามเครื่องบน GitHub Pages สามารถเชื่อม <b>Supabase ฟรี</b> ด้วยไฟล์ <code>supabase/schema.sql</code> ใน Repo ได้ทันที
          </div>
        )}
        {defaultPin && tab !== "settings" && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-honey-50 px-4 py-3 text-sm text-honey-600">
            ⚠️ ยังใช้ PIN เริ่มต้น (1234) และพร้อมเพย์ตัวอย่างอยู่ — ไปที่ &quot;ตั้งค่า&quot; เพื่อใส่เลขพร้อมเพย์จริงและเปลี่ยน PIN
            <button className="btn-honey btn-sm" onClick={() => setTab("settings")}>ไปตั้งค่า</button>
          </div>
        )}
        {tab === "queue" && <QueueTab orders={orders} serverOffset={offset} onChange={load} />}
        {tab === "prep" && <PrepTab orders={orders} />}
        {tab === "slots" && <SlotsTab />}
        {tab === "menu" && <MenuTab />}
        {tab === "dash" && <DashboardTab onChange={load} />}
        {tab === "history" && <HistoryTab />}
        {tab === "settings" && <SettingsTab onSaved={load} />}
      </main>
    </div>
  );
}
