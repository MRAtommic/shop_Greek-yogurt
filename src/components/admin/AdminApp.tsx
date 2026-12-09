"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  BarChart3,
  ClipboardList,
  Clock,
  ExternalLink,
  LogOut,
  Settings,
  UtensilsCrossed,
  Volume2,
  VolumeX,
} from "lucide-react";
import { assetPath, type OrderRow } from "@/lib/shared";
import { CLOUD_SYNCED } from "@/lib/clientApi";
import { api, beep } from "./api";
import QueueTab from "./QueueTab";
import DashboardTab from "./DashboardTab";
import { MenuTab, SettingsTab, SlotsTab } from "./ManageTabs";

type Tab = "queue" | "slots" | "menu" | "dash" | "settings";

const TABS: { id: Tab; label: string; Icon: typeof ClipboardList }[] = [
  { id: "queue", label: "คิวออเดอร์", Icon: ClipboardList },
  { id: "slots", label: "รอบจัดส่ง", Icon: Clock },
  { id: "menu", label: "เมนู & ของหมด", Icon: UtensilsCrossed },
  { id: "dash", label: "สรุปยอดขาย", Icon: BarChart3 },
  { id: "settings", label: "ตั้งค่า", Icon: Settings },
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

  if (authed === null) return <div className="flex min-h-screen items-center justify-center font-cute text-cocoa-500">กำลังโหลด…</div>;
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
    <div className="flex min-h-screen items-center justify-center bg-cream-100 p-4">
      <form onSubmit={go} className="card w-full max-w-sm p-8 text-center">
        <Image
          src={assetPath("/images/shop-logo.png")}
          alt="กรีกโยเกิร์ต"
          width={56}
          height={56}
          className="mx-auto mb-3 h-14 w-14 rounded-full object-cover shadow-soft ring-2 ring-cream-300"
        />
        <h1 className="font-cute text-2xl font-bold text-cocoa-800">ระบบหลังบ้านร้านค้า</h1>
        <p className="mb-5 mt-1 text-sm text-cocoa-400">สำหรับเจ้าของร้านเท่านั้น — กรุณากรอกรหัสผ่าน</p>
        <input autoFocus type="password" className="field text-center text-xl tracking-[0.3em]" value={pin} onChange={(e) => { setPin(e.target.value); setErr(""); }} placeholder="รหัสผ่าน" />
        {err && <p className="mt-3 rounded-xl bg-berry-50 px-3 py-2 text-sm font-medium text-berry-700">{err}</p>}
        <button className="btn-primary mt-4 w-full !py-3 text-base" disabled={!pin}>เข้าสู่ระบบ</button>
        <Link href="/" className="mt-4 inline-block text-xs text-cocoa-400 hover:underline">← กลับหน้าร้าน</Link>
      </form>
    </div>
  );
}

function Panel({ onLogout, defaultPin }: { onLogout: () => void; defaultPin: boolean }) {
  const [tab, setTab] = useState<Tab>("queue");
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [historyOrders, setHistoryOrders] = useState<OrderRow[]>([]);
  const [offset, setOffset] = useState(0);
  const [shopOpen, setShopOpen] = useState(true);
  const [shopBusy, setShopBusy] = useState(false);
  const [shopPin, setShopPin] = useState<{ lat: number; lng: number }>({ lat: 13.7563, lng: 100.5018 });
  const [sound, setSound] = useState(true);
  const [toast, setToast] = useState("");
  const known = useRef<Set<string> | null>(null);
  const soundRef = useRef(true);
  soundRef.current = sound;

  useEffect(() => { setSound(localStorage.getItem("yg_sound") !== "0"); }, []);

  const load = useCallback(async (withHistory = true) => {
    const r = await api<{ orders: OrderRow[]; now: number; shopOpen: boolean; shop?: { lat: number; lng: number } }>("/api/admin/orders?scope=active");
    if (r.status === 401) return location.reload();
    if (!r.ok) return;
    setOrders(r.data.orders);
    setOffset(r.data.now - Date.now());
    setShopOpen(r.data.shopOpen);
    if (r.data.shop) setShopPin(r.data.shop);
    const codes = new Set(r.data.orders.map((o) => o.code));
    if (known.current) {
      const fresh = r.data.orders.filter((o) => !known.current!.has(o.code));
      if (fresh.length) {
        if (soundRef.current) beep();
        setToast(`ออเดอร์ใหม่: ${fresh.map((o) => o.nickname).join(", ")}`);
        setTimeout(() => setToast(""), 6000);
      }
    }
    known.current = codes;
    if (withHistory) {
      const rh = await api<{ orders: OrderRow[] }>("/api/admin/orders?scope=history");
      if (rh.ok) setHistoryOrders(rh.data.orders);
    }
  }, []);

  useEffect(() => {
    load(true);
    const t = setInterval(() => load(false), 8000);
    return () => clearInterval(t);
  }, [load]);

  async function toggleShop() {
    if (shopBusy) return;
    const next = !shopOpen;
    setShopOpen(next);
    setShopBusy(true);
    const r = await api("/api/admin/settings", "PUT", { shop_open: next });
    setShopBusy(false);
    if (r.status === 401) return location.reload();
    if (!r.ok) {
      setShopOpen(!next);
      setToast(r.data.error || "เปลี่ยนสถานะร้านไม่สำเร็จ กรุณาลองใหม่");
      setTimeout(() => setToast(""), 4000);
      return;
    }
    setToast(next ? "เปิดรับออเดอร์แล้ว" : "ปิดร้านชั่วคราวแล้ว");
    setTimeout(() => setToast(""), 3000);
    load(false);
  }

  const slipCount = orders.filter((o) => o.status === "slip_review").length;

  return (
    <div className="min-h-screen bg-cream-100">
      <header className="sticky top-0 z-30 border-b border-cream-300/70 bg-cream-50/90 backdrop-blur-md no-print">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <Image
              src={assetPath("/images/shop-logo.png")}
              alt="กรีกโยเกิร์ต"
              width={40}
              height={40}
              className="h-10 w-10 rounded-full object-cover shadow-soft ring-1 ring-cream-300"
            />
            <div className="font-cute font-bold leading-tight text-cocoa-800">
              หลังบ้าน<span className="block text-[11px] font-medium text-cocoa-400">กรีกโยเกิร์ต · @yogreek._yogurt</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => { const v = !sound; setSound(v); localStorage.setItem("yg_sound", v ? "1" : "0"); if (v) beep(); }} className="btn-soft btn-sm">
              {sound ? <Volume2 className="h-3.5 w-3.5 text-cocoa-600" /> : <VolumeX className="h-3.5 w-3.5 text-cocoa-400" />}
              {sound ? "เสียงเปิด" : "เสียงปิด"}
            </button>
            <button type="button" onClick={toggleShop} disabled={shopBusy} className="btn-soft btn-sm">
              <span className={`h-2 w-2 rounded-full ${shopOpen ? "bg-sage-600" : "bg-berry-600"}`} />
              {shopBusy ? "กำลังบันทึก…" : shopOpen ? "ร้านเปิดอยู่ (กดปิด)" : "ร้านปิดชั่วคราว (กดเปิด)"}
            </button>
            <Link href="/" target="_blank" className="btn-soft btn-sm">
              หน้าร้าน <ExternalLink className="h-3 w-3" />
            </Link>
            <button onClick={onLogout} className="btn-soft btn-sm">
              <LogOut className="h-3.5 w-3.5" /> ล็อกหน้าจอ
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1.5 overflow-x-auto px-4 pb-3">
          {TABS.map(({ id, label, Icon }) => (
            <button key={id} onClick={() => setTab(id)}
              className={`relative inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition ${tab === id ? "bg-caramel-500 text-white shadow-soft" : "border border-cream-300/80 bg-white/80 text-cocoa-600 hover:bg-white hover:text-cocoa-800"}`}>
              <Icon className="h-4 w-4" />
              {label}
              {id === "queue" && slipCount > 0 && (
                <span className={`ml-1 rounded-full px-1.5 py-0.5 text-[11px] font-bold ${tab === id ? "bg-white text-caramel-600" : "bg-caramel-100 text-caramel-700"}`}>
                  {slipCount}
                </span>
              )}
            </button>
          ))}
        </nav>
      </header>

      {toast && <div className="pop fixed left-1/2 top-24 z-50 -translate-x-1/2 rounded-full bg-caramel-500 px-6 py-3 text-sm font-semibold text-white shadow-float">{toast}</div>}

      <main className="mx-auto max-w-6xl px-4 py-6">
        {(defaultPin || !CLOUD_SYNCED) && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-cream-300 bg-white px-4 py-2.5 text-xs text-cocoa-500">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {defaultPin && <span>ตอนนี้ยังใช้รหัสผ่านเริ่มต้น (1234) — แนะนำให้เปลี่ยนรหัสผ่านใหม่</span>}
              {!CLOUD_SYNCED && <span>โหมด LocalStorage (เชื่อม Supabase ด้วย <code>supabase/schema.sql</code> เพื่อรับออเดอร์ข้ามเครื่อง)</span>}
            </div>
            {defaultPin && tab !== "settings" && (
              <button className="font-semibold text-caramel-600 hover:underline" onClick={() => setTab("settings")}>
                ไปเปลี่ยนรหัสผ่าน →
              </button>
            )}
          </div>
        )}
        {tab === "queue" && <QueueTab orders={orders} historyOrders={historyOrders} serverOffset={offset} shopPin={shopPin} onChange={load} />}
        {tab === "slots" && <SlotsTab />}
        {tab === "menu" && <MenuTab />}
        {tab === "dash" && <DashboardTab onChange={load} />}
        {tab === "settings" && <SettingsTab onSaved={load} />}
      </main>
    </div>
  );
}
