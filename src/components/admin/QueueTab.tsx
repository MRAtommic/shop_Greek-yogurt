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
  awaiting_payment: "bg-cream-200 text-cocoa-500",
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
    body{font-family:Tahoma,sans-serif;width:300px;margin:8px auto;font-size:13px;color:#000}
    h1{font-size:18px;margin:0;text-align:center} .c{text-align:center} hr{border:0;border-top:1px dashed #000;margin:8px 0}
    .cup{margin:6px 0;line-height:1.5} .big{font-size:20px;font-weight:bold}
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
        <p className="font-cute text-lg font-semibold text-cocoa-500">ยังไม่มีออเดอร์ที่ต้องทำ</p>
        <p className="mt-1 text-sm">ออเดอร์ใหม่จะเด้งขึ้นที่นี่พร้อมเสียงแจ้งเตือน</p>
      </div>
    );

  let rank = 0;
  const today = bkk().date;

  return (
    <div className="space-y-6">
      <p className="text-xs text-cocoa-400">
        เรียงตามรอบส่งที่ใกล้ถึงที่สุดก่อน (ความสำคัญสูงสุดอยู่บนสุด) · ในรอบเดียวกันเรียงตามเวลาที่สั่ง
      </p>
      {groups.map((g) => {
        const minutes = (g.ms - nowMs) / 60000;
        const urg = urgencyOf(minutes);
        const cups = g.orders.filter((o) => o.status !== "awaiting_payment").reduce((s, o) => s + cupCount(o.items), 0);
        return (
          <section key={g.slotId} className={`card overflow-hidden ${urg === "critical" || urg === "overdue" ? "!border-berry-600/60" : ""}`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cream-300 bg-cream-100 px-5 py-3">
              <div className="flex items-center gap-3">
                <span className="font-cute text-3xl font-bold text-cocoa-800">{g.time}</span>
                <div className="text-xs leading-tight text-cocoa-500">
                  <div className="font-semibold">{thaiDate(g.date, today)}</div>
                  <div>{g.orders.length} ออเดอร์ · {cups} ถ้วย</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-cocoa-600">{countdownText(minutes)}</span>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${URG_STYLE[urg]}`}>
                  {URGENCY_LABEL[urg]}
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="bg-cream-50 text-xs text-cocoa-400">
                  <tr>
                    <th className="w-12 px-4 py-2.5">คิว</th>
                    <th className="px-2 py-2.5">ลูกค้า</th>
                    <th className="px-2 py-2.5">รายการที่ต้องทำ</th>
                    <th className="px-2 py-2.5">ส่งที่</th>
                    <th className="px-2 py-2.5 text-right">ยอด</th>
                    <th className="px-2 py-2.5">สถานะ</th>
                    <th className="px-4 py-2.5 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cream-200">
                  {g.orders.map((o) => {
                    const paid = o.status !== "awaiting_payment";
                    const done = o.status === "ready";
                    if (paid) rank += 1;
                    const nx = NEXT[o.status];
                    return (
                      <FragmentRow key={o.code}>
                        <tr className={`align-top ${!paid ? "bg-cream-50/70 text-cocoa-400" : ""} ${done ? "opacity-70" : ""}`}>
                          <td className="px-4 py-3">
                            {paid ? (
                              <span className={`flex h-8 w-8 items-center justify-center rounded-full font-cute text-sm font-bold ${rank === 1 ? "bg-caramel-500 text-white" : "bg-cream-200 text-cocoa-600"}`}>{rank}</span>
                            ) : <span className="text-xs">—</span>}
                          </td>
                          <td className="px-2 py-3">
                            <div className="font-semibold text-cocoa-800">{o.nickname}</div>
                            <div className="text-xs text-cocoa-400">{o.code}</div>
                            <a href={`tel:${o.phone}`} className="mt-0.5 inline-flex items-center gap-1 text-xs text-caramel-600 hover:underline">
                              <Phone className="h-3 w-3" /> {o.phone}
                            </a>
                            {o.contact && <div className="text-xs text-cocoa-400">{o.contact_type}: {o.contact}</div>}
                          </td>
                          <td className="px-2 py-3">
                            {o.items.map((c, i) => (
                              <div key={i} className="mb-1.5 leading-snug last:mb-0">
                                <span className="mr-1.5 rounded-md bg-caramel-500 px-1.5 py-0.5 text-xs font-bold text-white">{c.size.replace("Size ", "")}×{c.qty}</span>
                                <span className="text-cocoa-700">{c.fruits.join(" · ")}</span>
                                <div className="text-xs text-cocoa-500">กราโนล่า: {c.granola}</div>
                                {c.addons.map((a, j) => (
                                  <div key={j} className="text-xs font-semibold text-honey-600">+ {a.name}{a.pick ? ` : ${a.pick}` : ""}</div>
                                ))}
                              </div>
                            ))}
                            {o.note && <div className="mt-1 rounded-lg bg-honey-50 px-2 py-1 text-xs text-honey-600">หมายเหตุ: {o.note}</div>}
                          </td>
                          <td className="px-2 py-3">
                            <div className="font-medium text-cocoa-700">{o.dorm}</div>
                            <div className="text-xs text-cocoa-500">{o.spot}</div>
                            {o.lat != null && o.lng != null && (
                              <div className="mt-1 flex gap-2.5 text-xs">
                                <a className="inline-flex items-center gap-1 font-semibold text-sage-600 hover:underline" target="_blank" href={mapsNav(o.lat, o.lng)}>
                                  <Navigation className="h-3 w-3" /> นำทาง
                                </a>
                                <a className="inline-flex items-center gap-1 text-cocoa-400 hover:underline" target="_blank" href={mapsView(o.lat, o.lng)}>
                                  <MapPin className="h-3 w-3" /> แผนที่
                                </a>
                              </div>
                            )}
                          </td>
                          <td className="px-2 py-3 text-right font-cute font-bold">{money(o.total)}</td>
                          <td className="px-2 py-3">
                            <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${STATUS_STYLE[o.status]}`}>{STATUS_LABEL[o.status]}</span>
                            {o.has_slip ? (
                              <button onClick={async () => { const src = await resolveSlipSrc(o.code); setSlip({ code: o.code, src }); }} className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-caramel-600 hover:underline">
                                <Receipt className="h-3 w-3" /> ดูสลิป
                              </button>
                            ) : null}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-col items-end gap-1.5">
                              {nx && (
                                <button disabled={busy === o.code} onClick={() => setStatus(o, nx.to)} className={`${nx.cls} btn-sm`}>
                                  {o.status === "slip_review" && <Check className="h-3 w-3" />}
                                  {nx.label}
                                </button>
                              )}
                              {o.status === "slip_review" && <button onClick={() => setStatus(o, "awaiting_payment")} className="btn-danger btn-sm">สลิปไม่ถูกต้อง</button>}
                              <div className="flex gap-1.5">
                                <button onClick={() => printOrder(o)} className="btn-soft btn-sm" title="พิมพ์ใบสรุปแปะถุง">
                                  <Printer className="h-3.5 w-3.5" />
                                </button>
                                <button onClick={() => setOpen(open === o.code ? null : o.code)} className="btn-soft btn-sm">
                                  <MoreHorizontal className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                        {open === o.code && (
                          <tr className="bg-cream-50">
                            <td colSpan={7} className="px-4 py-3">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="text-cocoa-400">ตั้งสถานะ:</span>
                                {(["slip_review", "queued", "making", "ready", "delivered"] as OrderStatus[]).map((st) => (
                                  <button key={st} onClick={() => setStatus(o, st)} className={`rounded-full px-3 py-1 font-semibold ${o.status === st ? STATUS_STYLE[st] : "border border-cream-300 bg-white text-cocoa-500"}`}>{STATUS_LABEL[st]}</button>
                                ))}
                                <button onClick={() => setStatus(o, "cancelled")} className="btn-danger btn-sm ml-auto">ยกเลิกออเดอร์</button>
                              </div>
                            </td>
                          </tr>
                        )}
                      </FragmentRow>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}

      {slip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-cocoa-900/70 p-4" onClick={() => setSlip(null)}>
          <div className="max-h-full overflow-auto rounded-3xl bg-white p-3" onClick={(e) => e.stopPropagation()}>
            {slip.src ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={slip.src} alt="slip" className="max-h-[80vh] rounded-2xl" />
            ) : (
              <div className="p-8 text-sm text-cocoa-400">ไม่พบรูปสลิป</div>
            )}
            <div className="mt-3 flex justify-between gap-2">
              {(() => {
                const o = orders.find((x) => x.code === slip.code);
                return o ? <span className="self-center text-sm font-cute font-semibold">ยอดที่ต้องได้รับ: {money(o.total)}</span> : <span />;
              })()}
              <button onClick={() => setSlip(null)} className="btn-soft btn-sm">ปิด</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FragmentRow({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
