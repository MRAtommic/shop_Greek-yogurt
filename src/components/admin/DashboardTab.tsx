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
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cream-300 bg-white px-4 py-3 text-sm">
          <span className="text-cocoa-600">มีออเดอร์ตัวอย่าง {s.demoCount} รายการ (ไม่นับรวมในยอดขาย)</span>
          <button className="btn-soft btn-sm text-berry-700" onClick={async () => {
            if (!confirm("ลบออเดอร์ตัวอย่างและรอบเวลาตัวอย่างทั้งหมด?")) return;
            await api("/api/admin/clear-demo", "POST"); await load(); onChange();
          }}>ล้างข้อมูลตัวอย่าง</button>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat t="ยอดขายวันนี้" v={money(s.today.revenue)} sub={`${s.today.orders} ออเดอร์ · ${s.today.cups} ถ้วย`} accent />
        <Stat t="ยอดขายเดือนนี้" v={money(s.month.revenue)} sub={`${s.month.orders} ออเดอร์ · ${s.month.cups} ถ้วย`} />
        <Stat t="รอตรวจสลิป" v={String(s.pendingSlips)} sub="ออเดอร์" />
        <Stat t="เฉลี่ย/ออเดอร์" v={s.month.orders ? money(Math.round(s.month.revenue / s.month.orders)) : "—"} sub="เดือนนี้" />
      </div>

      <div className="card p-5 sm:p-6">
        <h3 className="mb-4 font-cute text-lg font-semibold text-cocoa-800">ยอดขาย 7 วันล่าสุด</h3>
        <div className="flex h-44 items-end gap-2 sm:gap-3">
          {s.days.map((d) => (
            <div key={d.date} className="flex flex-1 flex-col items-center justify-end gap-1">
              <span className="text-[10px] font-semibold text-cocoa-500 sm:text-xs">{d.revenue ? money(d.revenue) : ""}</span>
              <div className={`w-full rounded-t-xl ${d.date === today ? "bg-caramel-500" : "bg-cream-300"}`} style={{ height: `${Math.max(4, (d.revenue / max) * 120)}px` }} />
              <span className="text-[10px] text-cocoa-400 sm:text-xs">{thaiDate(d.date).split(" ").slice(0, 2).join(" ")}</span>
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
  <div className={`card p-4 sm:p-5 ${accent ? "!bg-cocoa-800 !text-white" : ""}`}>
    <div className={`text-xs font-semibold ${accent ? "text-white/75" : "text-cocoa-400"}`}>{t}</div>
    <div className="mt-1 font-cute text-2xl font-bold sm:text-3xl">{v}</div>
    <div className={`text-xs ${accent ? "text-white/75" : "text-cocoa-400"}`}>{sub}</div>
  </div>
);

function Rank({ t, rows, unit }: { t: string; rows: { name: string; count: number }[]; unit: string }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div className="card p-5">
      <h3 className="mb-3 font-cute font-semibold text-cocoa-800">{t}</h3>
      {rows.length === 0 && <p className="text-sm text-cocoa-400">ยังไม่มีข้อมูล</p>}
      <div className="space-y-3">
        {rows.slice(0, 7).map((r) => (
          <div key={r.name}>
            <div className="mb-1 flex justify-between text-sm"><span className="text-cocoa-700">{r.name}</span><span className="font-semibold text-cocoa-800">{r.count} {unit}</span></div>
            <div className="h-2 rounded-full bg-cream-200"><div className="h-2 rounded-full bg-caramel-500" style={{ width: `${(r.count / max) * 100}%` }} /></div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function HistoryTab({ onChange }: { onChange?: () => void }) {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(() => {
    api<{ orders: OrderRow[] }>("/api/admin/orders?scope=history").then((r) => r.ok && setOrders(r.data.orders));
  }, []);
  useEffect(() => { load(); }, [load]);
  void addDays;

  async function restore(code: string) {
    await api(`/api/admin/orders/${code}`, "PATCH", { status: "ready" });
    load();
    onChange?.();
  }

  return (
    <div className="card overflow-hidden">
      {orders.length === 0 ? (
        <div className="p-10 text-center text-sm text-cocoa-400">ยังไม่มีประวัติ (14 วันล่าสุด)</div>
      ) : (
        <div className="divide-y divide-cream-200">
          {orders.map((o) => (
            <div key={o.code}>
              <div onClick={() => setOpen(open === o.code ? null : o.code)} className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm hover:bg-cream-50">
                <div>
                  <div className="font-semibold text-cocoa-800">{o.nickname} <span className="font-normal text-cocoa-400">· {o.code}</span></div>
                  <div className="text-xs text-cocoa-500">{thaiDate(o.slot_date)} {o.slot_time} น. · {o.dorm} · {cupCount(o.items)} ถ้วย</div>
                </div>
                <div className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                  <span className="font-cute text-base font-bold text-cocoa-800">{money(o.total)}</span>
                  <span className={`rounded-full border px-3 py-0.5 text-xs font-semibold ${o.status === "cancelled" ? "border-berry-100 bg-berry-50 text-berry-700" : "border-cream-300 bg-cream-50 text-cocoa-700"}`}>
                    {STATUS_LABEL[o.status]}
                  </span>
                  {o.status === "delivered" && (
                    <button onClick={() => restore(o.code)} className="btn-soft btn-sm">ย้อนกลับคิว</button>
                  )}
                </div>
              </div>
              {open === o.code && (
                <div className="border-t border-cream-200 bg-cream-50/70 px-5 py-3 text-sm text-cocoa-600">
                  <div className="mb-1 text-xs text-cocoa-400">โทร {o.phone} · จุดนัดรับ: {o.spot}{o.note ? ` · หมายเหตุ: ${o.note}` : ""}</div>
                  {o.items.map((c, i) => (
                    <div key={i}>• {c.size} × {c.qty}: {c.fruits.join(", ")} · กราโนล่า {c.granola}{c.addons.map((a) => ` + ${a.name}${a.pick ? ` (${a.pick})` : ""}`).join("")}</div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
