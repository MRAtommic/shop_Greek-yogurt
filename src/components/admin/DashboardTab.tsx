"use client";

import { useCallback, useEffect, useState } from "react";
import { addDays, bkk, money, STATUS_LABEL, thaiDate, cupCount, type OrderRow } from "@/lib/shared";
import { api } from "./api";

type Stats = {
  today: { revenue: number; orders: number; cups: number };
  month: { revenue: number; orders: number; cups: number };
  days: { date: string; revenue: number; orders: number; cups: number }[];
  topFruit: { name: string; count: number }[];
  topGranola: { name: string; count: number }[];
  sizes: { name: string; count: number }[];
  pendingSlips: number;
  demoCount: number;
};

export default function DashboardTab({ onChange }: { onChange: () => void }) {
  const [s, setS] = useState<Stats | null>(null);
  const load = useCallback(async () => {
    const r = await api<Stats>("/api/admin/stats");
    if (r.ok) setS(r.data);
  }, []);
  useEffect(() => { load(); }, [load]);

  if (!s) return <div className="p-10 text-center text-cocoa-400">กำลังโหลด…</div>;
  const max = Math.max(1, ...s.days.map((d) => d.revenue));
  const today = bkk().date;

  return (
    <div className="space-y-5">
      {s.demoCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-dashed border-honey-400 bg-honey-50 p-4 text-sm">
          <span className="font-medium text-honey-600">มีออเดอร์ตัวอย่าง {s.demoCount} รายการ (ไม่นับรวมในยอดขาย)</span>
          <button className="btn-danger btn-sm" onClick={async () => {
            if (!confirm("ลบออเดอร์ตัวอย่างและรอบเวลาตัวอย่างทั้งหมด?")) return;
            await api("/api/admin/clear-demo", "POST"); await load(); onChange();
          }}>ล้างข้อมูลตัวอย่าง</button>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat t="ยอดขายวันนี้" v={money(s.today.revenue)} sub={`${s.today.orders} ออเดอร์ · ${s.today.cups} ถ้วย`} accent />
        <Stat t="ยอดขายเดือนนี้" v={money(s.month.revenue)} sub={`${s.month.orders} ออเดอร์ · ${s.month.cups} ถ้วย`} />
        <Stat t="รอตรวจสลิป" v={String(s.pendingSlips)} sub="ออเดอร์" />
        <Stat t="เฉลี่ย/ออเดอร์ (เดือนนี้)" v={s.month.orders ? money(Math.round(s.month.revenue / s.month.orders)) : "—"} sub="" />
      </div>

      <div className="card p-5">
        <h3 className="mb-4 font-cute text-lg font-semibold">ยอดขาย 7 วันล่าสุด (ตามวันที่ส่ง)</h3>
        <div className="flex h-44 items-end gap-3">
          {s.days.map((d) => (
            <div key={d.date} className="flex flex-1 flex-col items-center justify-end gap-1">
              <span className="text-[11px] font-semibold text-cocoa-500">{d.revenue ? money(d.revenue) : ""}</span>
              <div className={`w-full rounded-t-xl ${d.date === today ? "bg-caramel-500" : "bg-honey-400/80"}`} style={{ height: `${Math.max(4, (d.revenue / max) * 120)}px` }} />
              <span className="text-[11px] text-cocoa-400">{thaiDate(d.date).split(" ").slice(0, 2).join(" ")}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        <Rank t="ผลไม้ขายดี (เดือนนี้)" rows={s.topFruit} unit="ที่" />
        <Rank t="กราโนล่าขายดี" rows={s.topGranola} unit="ที่" />
        <Rank t="ไซส์" rows={s.sizes} unit="ถ้วย" />
      </div>
    </div>
  );
}

const Stat = ({ t, v, sub, accent }: { t: string; v: string; sub: string; accent?: boolean }) => (
  <div className={`card p-5 ${accent ? "!bg-caramel-500 !text-white" : ""}`}>
    <div className={`text-xs font-semibold ${accent ? "text-white/80" : "text-cocoa-400"}`}>{t}</div>
    <div className="mt-1 font-cute text-3xl font-bold">{v}</div>
    <div className={`text-xs ${accent ? "text-white/80" : "text-cocoa-400"}`}>{sub}</div>
  </div>
);

function Rank({ t, rows, unit }: { t: string; rows: { name: string; count: number }[]; unit: string }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div className="card p-5">
      <h3 className="mb-3 font-cute font-semibold">{t}</h3>
      {rows.length === 0 && <p className="text-sm text-cocoa-400">ยังไม่มีข้อมูล</p>}
      <div className="space-y-2.5">
        {rows.slice(0, 7).map((r) => (
          <div key={r.name}>
            <div className="mb-0.5 flex justify-between text-sm"><span>{r.name}</span><span className="font-semibold">{r.count} {unit}</span></div>
            <div className="h-2 rounded-full bg-cream-200"><div className="h-2 rounded-full bg-honey-400" style={{ width: `${(r.count / max) * 100}%` }} /></div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function HistoryTab() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  useEffect(() => {
    api<{ orders: OrderRow[] }>("/api/admin/orders?scope=history").then((r) => r.ok && setOrders(r.data.orders));
  }, []);
  void addDays;
  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="bg-cream-100 text-xs text-cocoa-400"><tr><th className="px-4 py-2.5">รอบส่ง</th><th className="px-2 py-2.5">รหัส</th><th className="px-2 py-2.5">ลูกค้า</th><th className="px-2 py-2.5">ถ้วย</th><th className="px-2 py-2.5 text-right">ยอด</th><th className="px-4 py-2.5">สถานะ</th></tr></thead>
        <tbody className="divide-y divide-cream-200">
          {orders.length === 0 && <tr><td colSpan={6} className="p-8 text-center text-cocoa-400">ยังไม่มีประวัติ (14 วันล่าสุด)</td></tr>}
          {orders.map((o) => (
            <tr key={o.code}>
              <td className="px-4 py-2.5">{thaiDate(o.slot_date)} {o.slot_time}</td>
              <td className="px-2 py-2.5 text-xs text-cocoa-400">{o.code}</td>
              <td className="px-2 py-2.5">{o.nickname} <span className="text-xs text-cocoa-400">· {o.dorm}</span></td>
              <td className="px-2 py-2.5">{cupCount(o.items)}</td>
              <td className="px-2 py-2.5 text-right font-semibold">{money(o.total)}</td>
              <td className="px-4 py-2.5"><span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${o.status === "cancelled" ? "bg-berry-100 text-berry-700" : "bg-sage-100 text-sage-700"}`}>{STATUS_LABEL[o.status]}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
