"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, MapPin, MoreHorizontal, Navigation, Phone, Printer, Receipt } from "lucide-react";
import {
  countdownText,
  cupCount,
  mapsNav,
  mapsView,
  money,
  slotMs,
  STATUS_LABEL,
  thaiDate,
  urgencyOf,
  URGENCY_LABEL,
  bkk,
  type OrderRow,
  type OrderStatus,
  type Urgency,
} from "@/lib/shared";
import { api } from "./api";
import { resolveSlipSrc } from "@/lib/clientApi";

const URG_STYLE: Record<Urgency, string> = {
  overdue: "bg-berry-600 text-white pulse-ring",
  critical: "bg-berry-600 text-white pulse-ring",
  soon: "bg-honey-400 text-cocoa-900",
  normal: "bg-sage-100 text-sage-700",
};

const STATUS_STYLE: Record<OrderStatus, string> = {
  awaiting_payment: "bg-cream-200 text-cocoa-600",
  slip_review: "bg-honey-100 text-honey-600",
  queued: "bg-caramel-100 text-caramel-700",
  making: "bg-caramel-500 text-white",
  ready: "bg-sage-600 text-white",
  delivered: "bg-sage-100 text-sage-700",
  cancelled: "bg-berry-100 text-berry-700",
};

const NEXT: Partial<Record<OrderStatus, { to: OrderStatus; label: string; cls: string }>> = {
  awaiting_payment: { to: "queued", label: "ได้รับเงินแล้ว", cls: "btn-soft" },
  slip_review: { to: "queued", label: "สลิปถูกต้อง", cls: "btn-sage" },
  queued: { to: "making", label: "เริ่มทำ", cls: "btn-primary" },
  making: { to: "ready", label: "ทำเสร็จ", cls: "btn-honey" },
  ready: { to: "delivered", label: "ส่งแล้ว", cls: "btn-sage" },
};

export function printOrder(o: OrderRow) {
  const w = window.open("", "_blank", "width=380,height=600");
  if (!w) return alert("เบราว์เซอร์บล็อกหน้าต่างพิมพ์ กรุณาอนุญาต pop-up");
  const lines = o.items
    .map(
      (c) => `<div class="cup"><b>${c.size} × ${c.qty}</b><br/>ผลไม้: ${c.fruits.join(", ")}<br/>กราโนล่า: ${c.granola}${c.addons
        .map((a) => `<br/>+ ${a.name}${a.pick ? ` (${a.pick})` : ""}`)
        .join("")}<br/>แถม: น้ำผึ้ง 1 กระปุก</div>`
    )
    .join("");
  w.document.write(`<html><head><meta charset="utf-8"><title>${o.code}</title><style>
    body{font-family:Tahoma,sans-serif;width:300px;margin:8px auto;font-size:14px;color:#000}
    h1{font-size:19px;margin:0;text-align:center} .c{text-align:center} hr{border:0;border-top:1px dashed #000;margin:8px 0}
    .cup{margin:8px 0;line-height:1.5} .big{font-size:22px;font-weight:bold}
  </style></head><body>
    <h1>กรีกโยเกิร์ต</h1><div class="c">@yogreek._yogurt</div><hr/>
    <div class="c big">${o.slot_time} น.</div><div class="c">${thaiDate(o.slot_date)}</div><hr/>
    <div class="big">${o.code}</div>
    <div>${o.nickname} · ${o.phone}</div>
    <div>${o.dorm} · ${o.spot}</div>
    ${o.note ? `<div>หมายเหตุ: ${o.note}</div>` : ""}<hr/>
    ${lines}<hr/>
    <div class="c big">รวม ${o.total}฿ (ส่งฟรี)</div>
    <script>window.onload=()=>{window.print();}</script></body></html>`);
  w.document.close();
}

export default function QueueTab({
  orders,
  serverOffset,
  onChange,
}: {
  orders: OrderRow[];
  serverOffset: number;
  onChange: () => void;
}) {
  const [tick, setTick] = useState(0);
  const [slip, setSlip] = useState<{ code: string; src: string } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState("");

  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 15000);
    return () => clearInterval(t);
  }, []);

  const nowMs = Date.now() + serverOffset + tick * 0;

  const groups = useMemo(() => {
    const map = new Map<number, { slotId: number; date: string; time: string; ms: number; orders: OrderRow[] }>();
    for (const o of orders) {
      let g = map.get(o.slot_id);
      if (!g) {
        g = { slotId: o.slot_id, date: o.slot_date, time: o.slot_time, ms: slotMs(o.slot_date, o.slot_time), orders: [] };
        map.set(o.slot_id, g);
      }
      g.orders.push(o);
    }
    const w = (s: OrderStatus) => (s === "ready" ? 2 : s === "awaiting_payment" ? 3 : 1);
    return [...map.values()]
      .sort((a, b) => a.ms - b.ms)
      .map((g) => ({
        ...g,
        orders: g.orders.sort((a, b) => w(a.status) - w(b.status) || a.created_at.localeCompare(b.created_at)),
      }));
  }, [orders]);

  async function setStatus(o: OrderRow, status: OrderStatus) {
    if (status === "cancelled" && !confirm(`ยกเลิกออเดอร์ ${o.code} ของ ${o.nickname}?`)) return;
    setBusy(o.code);
    await api(`/api/admin/orders/${o.code}`, "PATCH", { status });
    setBusy("");
    onChange();
  }

  if (groups.length === 0)
    return (
      <div className="card p-12 text-center text-cocoa-400">
        <p className="font-cute text-xl font-semibold text-cocoa-500">ยังไม่มีออเดอร์ที่ต้องทำ</p>
        <p className="mt-1 text-base">ออเดอร์ใหม่จะเด้งขึ้นที่นี่พร้อมเสียงแจ้งเตือน</p>
      </div>
    );

  let rank = 0;
  const today = bkk().date;

  return (
    <div className="space-y-6">
      <p className="text-sm text-cocoa-500">
        เรียงตามรอบส่งที่ใกล้ถึงที่สุดขึ้นก่อน (ความสำคัญสูงสุดอยู่บนสุด) · ในรอบเดียวกันเรียงตามเวลาที่สั่ง
      </p>

      {groups.map((g) => {
        const minutes = (g.ms - nowMs) / 60000;
        const urg = urgencyOf(minutes);
        const cups = g.orders.filter((o) => o.status !== "awaiting_payment").reduce((s, o) => s + cupCount(o.items), 0);
        return (
          <section key={g.slotId} className={`card overflow-hidden ${urg === "critical" || urg === "overdue" ? "!border-berry-600/60" : ""}`}>
            {/* Slot Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cream-300 bg-cream-100 px-6 py-4">
              <div className="flex items-center gap-4">
                <span className="font-cute text-3xl font-bold text-cocoa-800">{g.time} น.</span>
                <div className="text-sm leading-snug text-cocoa-600">
                  <div className="font-semibold">{thaiDate(g.date, today)}</div>
                  <div>{g.orders.length} ออเดอร์ · {cups} ถ้วยที่ยืนยันแล้ว</div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-base font-bold text-cocoa-700">{countdownText(minutes)}</span>
                <span className={`rounded-full px-4 py-1.5 text-sm font-bold ${URG_STYLE[urg]}`}>
                  {URGENCY_LABEL[urg]}
                </span>
              </div>
            </div>

            {/* Clean Structured Order Rows */}
            <div className="divide-y divide-cream-300/70">
              {g.orders.map((o) => {
                const paid = o.status !== "awaiting_payment";
                const done = o.status === "ready";
                if (paid) rank += 1;
                const nx = NEXT[o.status];

                return (
                  <div key={o.code} className={`p-5 transition ${!paid ? "bg-cream-50/70" : "bg-white"} ${done ? "opacity-75" : ""}`}>
                    <div className="grid gap-5 lg:grid-cols-[56px_210px_1fr_220px_190px] lg:items-start">
                      {/* 1. Queue Rank */}
                      <div className="flex items-center gap-3 lg:block">
                        {paid ? (
                          <span className={`flex h-10 w-10 items-center justify-center rounded-full font-cute text-base font-bold ${rank === 1 ? "bg-caramel-500 text-white shadow-soft" : "bg-cream-200 text-cocoa-700"}`}>
                            {rank}
                          </span>
                        ) : (
                          <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-cream-300 text-sm text-cocoa-400">
                            —
                          </span>
                        )}
                        <span className="font-cute text-base font-bold text-cocoa-800 lg:hidden">{o.nickname}</span>
                      </div>

                      {/* 2. Customer Info */}
                      <div className="space-y-1">
                        <div className="hidden font-cute text-lg font-bold text-cocoa-800 lg:block">{o.nickname}</div>
                        <div className="text-sm font-medium text-cocoa-400">รหัส {o.code}</div>
                        <a href={`tel:${o.phone}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-caramel-600 hover:underline">
                          <Phone className="h-3.5 w-3.5" /> {o.phone}
                        </a>
                        {o.contact && (
                          <div className="text-sm text-cocoa-500">{o.contact_type}: {o.contact}</div>
                        )}
                      </div>

                      {/* 3. Items to Make (Main Focus) */}
                      <div className="space-y-2.5">
                        {o.items.map((c, i) => (
                          <div key={i} className="rounded-2xl border border-cream-300/80 bg-cream-50/80 px-4 py-3">
                            <div className="flex flex-wrap items-baseline gap-2.5">
                              <span className="rounded-lg bg-caramel-500 px-2.5 py-0.5 text-sm font-bold text-white">
                                {c.size} × {c.qty}
                              </span>
                              <span className="text-base font-semibold text-cocoa-800">
                                {c.fruits.join(" · ")}
                              </span>
                            </div>
                            <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                              <span className="text-cocoa-600">กราโนล่า: <b>{c.granola}</b></span>
                              {c.addons.map((a, j) => (
                                <span key={j} className="font-semibold text-caramel-600">
                                  + {a.name}{a.pick ? ` (${a.pick})` : ""}
                                </span>
                              ))}
                            </div>
                          </div>
                        ))}
                        {o.note && (
                          <div className="rounded-xl border border-honey-400/50 bg-honey-50 px-3.5 py-2 text-sm font-medium text-cocoa-700">
                            หมายเหตุ: {o.note}
                          </div>
                        )}
                      </div>

                      {/* 4. Delivery Address */}
                      <div className="space-y-1.5">
                        <div className="text-base font-bold text-cocoa-800">{o.dorm}</div>
                        <div className="text-sm text-cocoa-600">{o.spot}</div>
                        {o.lat != null && o.lng != null && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            <a className="inline-flex items-center gap-1 rounded-full bg-sage-50 px-3 py-1 text-xs font-semibold text-sage-700 hover:bg-sage-100" target="_blank" href={mapsNav(o.lat, o.lng)}>
                              <Navigation className="h-3.5 w-3.5" /> นำทาง
                            </a>
                            <a className="inline-flex items-center gap-1 rounded-full border border-cream-300 bg-white px-3 py-1 text-xs font-medium text-cocoa-600 hover:bg-cream-50" target="_blank" href={mapsView(o.lat, o.lng)}>
                              <MapPin className="h-3.5 w-3.5" /> แผนที่
                            </a>
                          </div>
                        )}
                      </div>

                      {/* 5. Status, Slip & Actions */}
                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-cream-200 pt-3 lg:flex-col lg:items-end lg:border-0 lg:pt-0">
                        <div className="flex items-center gap-2.5 lg:flex-col lg:items-end lg:gap-1.5">
                          <span className="font-cute text-xl font-bold text-cocoa-800">{money(o.total)}</span>
                          <span className={`rounded-full px-3 py-1 text-xs font-bold ${STATUS_STYLE[o.status]}`}>
                            {STATUS_LABEL[o.status]}
                          </span>
                          {o.has_slip ? (
                            <button onClick={async () => { const src = await resolveSlipSrc(o.code); setSlip({ code: o.code, src }); }} className="inline-flex items-center gap-1 text-sm font-semibold text-caramel-600 hover:underline">
                              <Receipt className="h-4 w-4" /> ดูสลิป
                            </button>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2">
                          {nx && (
                            <button disabled={busy === o.code} onClick={() => setStatus(o, nx.to)} className={`${nx.cls} !px-4 !py-2 !text-sm`}>
                              {o.status === "slip_review" && <Check className="h-4 w-4" />}
                              {nx.label}
                            </button>
                          )}
                          {o.status === "slip_review" && (
                            <button onClick={() => setStatus(o, "awaiting_payment")} className="btn-danger !px-3.5 !py-2 !text-sm">
                              สลิปไม่ถูกต้อง
                            </button>
                          )}
                          <button onClick={() => printOrder(o)} className="btn-soft !px-3 !py-2" title="พิมพ์ใบสรุปแปะถุง">
                            <Printer className="h-4 w-4" />
                          </button>
                          <button onClick={() => setOpen(open === o.code ? null : o.code)} className="btn-soft !px-3 !py-2" title="เปลี่ยนสถานะอื่น">
                            <MoreHorizontal className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {open === o.code && (
                      <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl bg-cream-50 px-4 py-3 text-sm">
                        <span className="text-cocoa-500">ตั้งสถานะ:</span>
                        {(["slip_review", "queued", "making", "ready", "delivered"] as OrderStatus[]).map((st) => (
                          <button key={st} onClick={() => setStatus(o, st)} className={`rounded-full px-3.5 py-1.5 font-semibold ${o.status === st ? STATUS_STYLE[st] : "border border-cream-300 bg-white text-cocoa-600"}`}>
                            {STATUS_LABEL[st]}
                          </button>
                        ))}
                        <button onClick={() => setStatus(o, "cancelled")} className="btn-danger btn-sm ml-auto">ยกเลิกออเดอร์</button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      {slip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-cocoa-900/70 p-4" onClick={() => setSlip(null)}>
          <div className="max-h-full overflow-auto rounded-3xl bg-white p-4" onClick={(e) => e.stopPropagation()}>
            {slip.src ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={slip.src} alt="slip" className="max-h-[78vh] rounded-2xl" />
            ) : (
              <div className="p-8 text-base text-cocoa-400">ไม่พบรูปสลิป</div>
            )}
            <div className="mt-4 flex justify-between gap-2">
              {(() => {
                const o = orders.find((x) => x.code === slip.code);
                return o ? <span className="self-center text-base font-cute font-bold">ยอดที่ต้องได้รับ: {money(o.total)}</span> : <span />;
              })()}
              <button onClick={() => setSlip(null)} className="btn-soft">ปิด</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
