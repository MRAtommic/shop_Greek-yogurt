"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, ChevronUp, ExternalLink, Instagram, LocateFixed, MapPin, Navigation, Phone, Printer, Receipt, RotateCcw, Route } from "lucide-react";
import {
  countdownText,
  cupCount,
  igUrl,
  mapsMultiRoute,
  mapsNav,
  mapsView,
  money,
  optimizeDeliveryRoute,
  slotMs,
  STATUS_LABEL,
  thaiDate,
  urgencyOf,
  URGENCY_LABEL,
  bkk,
  type OptimizedStop,
  type OrderRow,
  type OrderStatus,
  type Urgency,
} from "@/lib/shared";
import { api } from "./api";
import { resolveSlipSrc } from "@/lib/clientApi";

const RouteMap = dynamic(() => import("@/components/RouteMap"), {
  ssr: false,
  loading: () => <div className="h-[240px] animate-pulse rounded-2xl bg-cream-200 sm:h-[280px]" />,
});

const STATUS_DOT: Record<OrderStatus, string> = {
  awaiting_payment: "bg-cocoa-400/60",
  slip_review: "bg-honey-500",
  queued: "bg-caramel-500",
  making: "bg-caramel-600",
  ready: "bg-sage-600",
  delivered: "bg-sage-600",
  cancelled: "bg-berry-600",
};

const NEXT: Partial<Record<OrderStatus, { to: OrderStatus; label: string }>> = {
  awaiting_payment: { to: "queued", label: "ได้รับเงินแล้ว" },
  slip_review: { to: "queued", label: "สลิปถูกต้อง" },
  queued: { to: "making", label: "เริ่มทำ" },
  making: { to: "ready", label: "ทำเสร็จ" },
  ready: { to: "delivered", label: "ส่งแล้ว" },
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

function shortSummary(o: OrderRow) {
  const sizes = o.items.map((c) => `${c.size.replace("Size ", "")}×${c.qty}`).join(", ");
  const hasAddon = o.items.some((c) => c.addons.length > 0);
  return { totalCups: cupCount(o.items), sizes, hasAddon };
}

export default function QueueTab({
  orders,
  historyOrders,
  serverOffset,
  shopPin,
  onChange,
}: {
  orders: OrderRow[];
  historyOrders: OrderRow[];
  serverOffset: number;
  shopPin?: { lat: number; lng: number };
  onChange: () => void;
}) {
  const [view, setView] = useState<"active" | "delivered" | "cancelled">("active");
  const [tick, setTick] = useState(0);
  const [slip, setSlip] = useState<{ code: string; src: string } | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  const [undo, setUndo] = useState<{ code: string; nickname: string; prev: OrderStatus } | null>(null);
  const [routeSlotOpen, setRouteSlotOpen] = useState<number | null>(null);
  const [sortByRoute, setSortByRoute] = useState(false);
  const [riderOrigin, setRiderOrigin] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsErr, setGpsErr] = useState("");
  const [focusedCode, setFocusedCode] = useState<string | null>(null);

  const defaultShop = useMemo(() => shopPin ?? { lat: 13.7563, lng: 100.5018 }, [shopPin]);
  const routeStart = riderOrigin ?? defaultShop;

  function useRiderGps() {
    if (!navigator.geolocation) {
      setGpsErr("อุปกรณ์นี้ไม่รองรับ GPS");
      return;
    }
    setGpsBusy(true);
    setGpsErr("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsBusy(false);
        setRiderOrigin({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        setGpsBusy(false);
        setGpsErr("เข้าถึงตำแหน่งไม่ได้ (อนุญาตสิทธิ์ GPS หรือใช้เริ่มจากร้านแทน)");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 15000);
    return () => clearInterval(t);
  }, []);

  const nowMs = Date.now() + serverOffset + tick * 0;
  const deliveredList = useMemo(
    () => historyOrders.filter((o) => o.status === "delivered").sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
    [historyOrders]
  );
  const cancelledList = useMemo(
    () => historyOrders.filter((o) => o.status === "cancelled").sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
    [historyOrders]
  );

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
    const prev = o.status;
    setBusy(o.code);
    const r = await api(`/api/admin/orders/${o.code}`, "PATCH", { status });
    setBusy("");
    if (r.status === 401) return location.reload();
    if (!r.ok) {
      alert(r.data.error || "อัปเดตสถานะไม่สำเร็จ");
      return;
    }
    if (status === "delivered") {
      setUndo({ code: o.code, nickname: o.nickname, prev });
      setTimeout(() => setUndo((u) => (u?.code === o.code ? null : u)), 9000);
    }
    onChange();
  }

  const today = bkk().date;

  return (
    <div className="space-y-5">
      {/* Mode Switch + Helper */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full border border-cream-300 bg-white p-1 shadow-soft">
          <button
            onClick={() => setView("active")}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${view === "active" ? "bg-caramel-500 text-white shadow-soft" : "text-cocoa-600 hover:text-cocoa-800"}`}
          >
            คิวที่ต้องทำ ({orders.length})
          </button>
          <button
            onClick={() => setView("delivered")}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition ${view === "delivered" ? "bg-caramel-500 text-white shadow-soft" : "text-cocoa-600 hover:text-cocoa-800"}`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            ส่งแล้ว ({deliveredList.length})
          </button>
          <button
            onClick={() => setView("cancelled")}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${view === "cancelled" ? "bg-caramel-500 text-white shadow-soft" : "text-cocoa-600 hover:text-cocoa-800"}`}
          >
            ยกเลิก ({cancelledList.length})
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {view === "active" && orders.some((o) => o.status !== "awaiting_payment" && o.lat != null && o.lng != null) && (
            <button
              type="button"
              onClick={() => setSortByRoute((v) => !v)}
              className={`btn-soft btn-sm ${sortByRoute ? "!border-caramel-500 !bg-caramel-50 !text-caramel-700" : ""}`}
            >
              <Route className="h-3.5 w-3.5" />
              {sortByRoute ? "กำลังเรียงตามจุดส่ง 1→2→3" : "เรียงคิวตามเส้นทางส่ง"}
            </button>
          )}
          <p className="text-sm text-cocoa-400">
            {view === "active"
              ? "กด \"เส้นทางส่ง\" ในแต่ละรอบเพื่อดูว่าต้องส่งตรงไหนก่อน"
              : view === "delivered"
                ? "รายการที่กดส่งสำเร็จแล้ว (14 วันล่าสุด) — กดดูรายละเอียดหรือย้อนกลับคิวได้"
                : "รายการที่ถูกยกเลิก (14 วันล่าสุด)"}
          </p>
        </div>
      </div>

      {/* Instant Undo Bar when seller taps "ส่งแล้ว" */}
      {undo && (
        <div className="pop flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sage-600/20 bg-sage-600 px-5 py-3 text-sm text-white shadow-card">
          <span>บันทึกว่าส่งออเดอร์ <b>{undo.code}</b> ({undo.nickname}) สำเร็จแล้ว</span>
          <button
            onClick={async () => {
              const target = undo;
              setUndo(null);
              await api(`/api/admin/orders/${target.code}`, "PATCH", { status: target.prev });
              onChange();
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-bold text-cocoa-800 hover:bg-cream-100"
          >
            <RotateCcw className="h-3.5 w-3.5" /> กดผิด · ย้อนกลับคิวเดิม
          </button>
        </div>
      )}

      {view === "delivered" || view === "cancelled" ? (
        (() => {
          const list = view === "delivered" ? deliveredList : cancelledList;
          return list.length === 0 ? (
            <div className="card p-12 text-center text-cocoa-400">
              <p className="font-cute text-lg font-semibold text-cocoa-600">
                {view === "delivered" ? "ยังไม่มีรายการที่ส่งแล้ว" : "ยังไม่มีรายการที่ถูกยกเลิก"}
              </p>
              <p className="mt-1 text-sm">
                {view === "delivered" ? "ออเดอร์ที่กด \"ส่งแล้ว\" จะมาอยู่ที่นี่เพื่อย้อนดูหรือดึงกลับคิวได้" : "รายการที่ยกเลิกใน 14 วันล่าสุดจะแสดงที่นี่"}
              </p>
            </div>
          ) : (
            <section className="card divide-y divide-cream-200 overflow-hidden">
              {list.map((o) => {
                const isOpen = expanded === o.code;
                const sum = shortSummary(o);
                return (
                  <OrderRowCard
                    key={o.code}
                    o={o}
                    sum={sum}
                    today={today}
                    isOpen={isOpen}
                    busy={busy === o.code}
                    onToggle={() => setExpanded(isOpen ? null : o.code)}
                    onStatus={(st) => setStatus(o, st)}
                    onSlip={async () => { const src = await resolveSlipSrc(o.code); setSlip({ code: o.code, src }); }}
                    historyMode
                  />
                );
              })}
            </section>
          );
        })()
      ) : groups.length === 0 ? (
        <div className="card p-12 text-center text-cocoa-400">
          <p className="font-cute text-xl font-semibold text-cocoa-600">ยังไม่มีออเดอร์ที่ต้องทำ</p>
          <p className="mt-1 text-base">ออเดอร์ใหม่จะเด้งขึ้นที่นี่พร้อมเสียงแจ้งเตือน</p>
        </div>
      ) : (
        (() => {
          let rank = 0;
          return groups.map((g) => {
            const minutes = (g.ms - nowMs) / 60000;
            const urg: Urgency = urgencyOf(minutes);
            const isUrgent = urg === "critical" || urg === "overdue";
            const cups = g.orders.filter((o) => o.status !== "awaiting_payment").reduce((s, o) => s + cupCount(o.items), 0);

            const routable = g.orders.filter((o) => o.status !== "awaiting_payment" && o.lat != null && o.lng != null);
            const missingPinCount = g.orders.filter((o) => o.status !== "awaiting_payment" && (o.lat == null || o.lng == null)).length;
            const routePlan = optimizeDeliveryRoute(
              routeStart,
              routable.map((o) => ({ order: o, lat: o.lat!, lng: o.lng! }))
            );
            const stopByCode = new Map(routePlan.ordered.map((s) => [s.order.code, s]));
            const isRouteOpen = routeSlotOpen === g.slotId;
            const displayOrders = sortByRoute
              ? [...g.orders].sort((a, b) => {
                  const sa = stopByCode.get(a.code)?.stopNo ?? 9999;
                  const sb = stopByCode.get(b.code)?.stopNo ?? 9999;
                  if (sa !== sb) return sa - sb;
                  return a.created_at.localeCompare(b.created_at);
                })
              : g.orders;

            return (
              <section key={g.slotId} className="card overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cream-300/80 bg-cream-50 px-5 py-4 sm:px-6">
                  <div className="flex items-center gap-4">
                    <span className="font-cute text-3xl font-bold text-cocoa-800">{g.time} น.</span>
                    <div className="text-sm leading-snug text-cocoa-500">
                      <div className="font-semibold text-cocoa-700">{thaiDate(g.date, today)}</div>
                      <div>{g.orders.length} ออเดอร์ · {cups} ถ้วย</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {routePlan.ordered.length > 0 && (
                      <button
                        type="button"
                        onClick={() => { setRouteSlotOpen(isRouteOpen ? null : g.slotId); setFocusedCode(null); }}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                          isRouteOpen
                            ? "bg-caramel-500 text-white shadow-soft"
                            : "border border-caramel-400/70 bg-white text-caramel-700 hover:bg-caramel-50"
                        }`}
                      >
                        <Route className="h-3.5 w-3.5" />
                        <span>เส้นทางส่ง ({routePlan.ordered.length} จุด · {routePlan.totalKm.toFixed(1)} กม.)</span>
                      </button>
                    )}
                    <span className={`text-base font-semibold ${isUrgent ? "text-berry-600" : "text-cocoa-500"}`}>
                      {countdownText(minutes)}
                    </span>
                    {isUrgent && (
                      <span className="rounded-full bg-berry-600 px-3.5 py-1 text-xs font-bold text-white">
                        {URGENCY_LABEL[urg]}
                      </span>
                    )}
                  </div>
                </div>

                {isRouteOpen && routePlan.ordered.length > 0 && (
                  <div className="border-b border-cream-200 bg-cream-50/70 p-4 sm:p-5">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
                      <div>
                        <h4 className="font-cute text-base font-bold text-cocoa-800">
                          เส้นทางส่งรอบ {g.time} น. · รวม ~{routePlan.totalKm.toFixed(1)} กม. (ประมาณ {routePlan.estMinutes} นาที)
                        </h4>
                        <p className="text-xs text-cocoa-500">
                          คำนวณจาก{riderOrigin ? "ตำแหน่ง GPS ปัจจุบันของคุณ" : "พิกัดร้าน"} ไปจุดใกล้ที่สุดก่อนอัตโนมัติ
                          {missingPinCount > 0 ? ` · มี ${missingPinCount} ออเดอร์ยังไม่มีพิกัดหมุด` : ""}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex overflow-hidden rounded-full border border-cream-300 bg-white text-xs font-semibold">
                          <button
                            type="button"
                            onClick={() => { setRiderOrigin(null); setGpsErr(""); }}
                            className={`px-3 py-1.5 ${!riderOrigin ? "bg-caramel-500 text-white" : "text-cocoa-600 hover:bg-cream-50"}`}
                          >
                            เริ่มจากร้าน
                          </button>
                          <button
                            type="button"
                            disabled={gpsBusy}
                            onClick={useRiderGps}
                            className={`inline-flex items-center gap-1 px-3 py-1.5 ${riderOrigin ? "bg-caramel-500 text-white" : "text-cocoa-600 hover:bg-cream-50"}`}
                          >
                            <LocateFixed className="h-3.5 w-3.5" />
                            {gpsBusy ? "กำลังหาตำแหน่ง…" : "ตำแหน่งฉันตอนนี้"}
                          </button>
                        </div>
                        <a
                          href={mapsMultiRoute(routeStart, routePlan.ordered)}
                          target="_blank"
                          rel="noreferrer"
                          className="btn-primary btn-sm"
                        >
                          <Navigation className="h-3.5 w-3.5" /> เปิดนำทางทุกจุดใน Google Maps
                          <ExternalLink className="h-3 w-3 opacity-80" />
                        </a>
                        {routePlan.ordered.length > 10 && (
                          <a
                            href={mapsMultiRoute(routePlan.ordered[9], routePlan.ordered.slice(10))}
                            target="_blank"
                            rel="noreferrer"
                            className="btn-soft btn-sm"
                          >
                            รอบที่ 2 (จุด 11–{routePlan.ordered.length})
                          </a>
                        )}
                      </div>
                    </div>

                    {gpsErr && <p className="mb-3 text-xs font-medium text-berry-700">{gpsErr}</p>}

                    <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
                      <RouteMap
                        start={{ ...routeStart, label: riderOrigin ? "ตำแหน่งฉัน" : "ร้าน" }}
                        stops={routePlan.ordered.map((s) => ({
                          stopNo: s.stopNo,
                          code: s.order.code,
                          label: s.order.nickname,
                          sub: `${s.order.dorm} · ${s.order.spot}`,
                          lat: s.lat,
                          lng: s.lng,
                        }))}
                        focusedCode={focusedCode}
                        onSelectStop={(c) => setFocusedCode(c)}
                      />

                      <ol className="max-h-[280px] space-y-2 overflow-y-auto pr-1">
                        {routePlan.ordered.map((s) => {
                          const o = s.order;
                          const selected = focusedCode === o.code;
                          const distText = s.legKm < 0.1 ? `${Math.round(s.legKm * 1000)} ม.` : `${s.legKm.toFixed(2)} กม.`;
                          return (
                            <li
                              key={o.code}
                              onClick={() => setFocusedCode(o.code)}
                              className={`flex cursor-pointer items-center justify-between gap-2.5 rounded-2xl border p-3 transition ${
                                selected
                                  ? "border-caramel-500 bg-white shadow-soft"
                                  : "border-cream-300/80 bg-white/90 hover:border-caramel-300"
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <span
                                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-cute text-xs font-bold text-white ${
                                    s.stopNo === 1 ? "bg-caramel-500" : "bg-cocoa-800"
                                  }`}
                                >
                                  {s.stopNo}
                                </span>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="truncate font-cute text-sm font-bold text-cocoa-800">{o.nickname}</span>
                                    {s.stopNo === 1 && (
                                      <span className="rounded-full bg-caramel-50 px-2 py-0.5 text-[10px] font-bold text-caramel-700">
                                        ไปส่งก่อน
                                      </span>
                                    )}
                                    <span className="text-xs text-cocoa-400">· {cupCount(o.items)} ถ้วย</span>
                                  </div>
                                  <div className="truncate text-xs text-cocoa-600">{o.dorm} · {o.spot}</div>
                                  <div className="text-[11px] text-cocoa-400">
                                    {s.stopNo === 1 ? `จากจุดเริ่ม ${distText}` : `ถัดจากจุดที่ ${s.stopNo - 1} อีก ${distText}`} · {STATUS_LABEL[o.status]}
                                  </div>
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                                <a
                                  href={mapsNav(s.lat, s.lng)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="btn-soft !px-2.5 !py-1.5 !text-xs"
                                  title="นำทางจุดนี้"
                                >
                                  <Navigation className="h-3.5 w-3.5" />
                                </a>
                                <button
                                  type="button"
                                  disabled={busy === o.code}
                                  onClick={() => setStatus(o, "delivered")}
                                  className="btn-sage !px-2.5 !py-1.5 !text-xs"
                                >
                                  ส่งแล้ว
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ol>
                    </div>
                  </div>
                )}

                <div className="divide-y divide-cream-200">
                  {displayOrders.map((o) => {
                    const paid = o.status !== "awaiting_payment";
                    if (paid) rank += 1;
                    const isOpen = expanded === o.code;
                    const sum = shortSummary(o);
                    const stopInfo = stopByCode.get(o.code);
                    return (
                      <OrderRowCard
                        key={o.code}
                        o={o}
                        rank={paid ? rank : null}
                        routeStop={stopInfo}
                        sum={sum}
                        today={today}
                        isOpen={isOpen}
                        busy={busy === o.code}
                        onToggle={() => setExpanded(isOpen ? null : o.code)}
                        onStatus={(st) => setStatus(o, st)}
                        onSlip={async () => { const src = await resolveSlipSrc(o.code); setSlip({ code: o.code, src }); }}
                      />
                    );
                  })}
                </div>
              </section>
            );
          });
        })()
      )}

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
                const o = [...orders, ...historyOrders].find((x) => x.code === slip.code);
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

function OrderRowCard({
  o,
  rank,
  routeStop,
  sum,
  today,
  isOpen,
  busy,
  onToggle,
  onStatus,
  onSlip,
  historyMode,
}: {
  o: OrderRow;
  rank?: number | null;
  routeStop?: OptimizedStop<{ order: OrderRow; lat: number; lng: number }>;
  sum: { totalCups: number; sizes: string; hasAddon: boolean };
  today: string;
  isOpen: boolean;
  busy: boolean;
  onToggle: () => void;
  onStatus: (st: OrderStatus) => void;
  onSlip: () => void;
  historyMode?: boolean;
}) {
  const paid = o.status !== "awaiting_payment";
  const done = o.status === "ready";
  const nx = NEXT[o.status];

  return (
    <div className={done ? "bg-sage-50/40" : !paid ? "bg-cream-50/60" : "bg-white"}>
      <div
        onClick={onToggle}
        className="flex cursor-pointer flex-col justify-between gap-3 px-4 py-4 transition hover:bg-cream-50/70 sm:flex-row sm:items-center sm:gap-4 sm:px-6"
      >
        <div className="flex min-w-0 flex-1 items-center gap-4">
          {!historyMode && (
            rank ? (
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-cute text-sm font-bold ${rank === 1 ? "bg-caramel-500 text-white shadow-soft" : "border border-cream-300 bg-cream-50 text-cocoa-700"}`}>
                {rank}
              </span>
            ) : (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-cream-200 text-sm text-cocoa-400">
                —
              </span>
            )
          )}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <span className="font-cute text-lg font-bold text-cocoa-800">{o.nickname}</span>
              <span className="text-sm text-cocoa-400">{o.code}</span>
              <span className="text-sm font-medium text-cocoa-600">{o.dorm}</span>
              {!historyMode && routeStop && (
                <span className="inline-flex items-center gap-1 rounded-full border border-caramel-200 bg-caramel-50 px-2.5 py-0.5 text-xs font-bold text-caramel-700">
                  ส่งจุดที่ {routeStop.stopNo} · {routeStop.legKm < 0.1 ? `${Math.round(routeStop.legKm * 1000)} ม.` : `${routeStop.legKm.toFixed(1)} กม.`}
                </span>
              )}
              {historyMode && (
                <span className="text-xs text-cocoa-400">รอบ {thaiDate(o.slot_date, today)} {o.slot_time} น.</span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-cocoa-500">
              <span className="font-semibold text-cocoa-700">{sum.totalCups} ถ้วย ({sum.sizes})</span>
              {sum.hasAddon && <span className="rounded-full border border-cream-300 bg-cream-50 px-2.5 py-0.5 text-xs text-cocoa-600">+ Add-on</span>}
              {o.note && <span className="rounded-full border border-cream-300 bg-cream-50 px-2.5 py-0.5 text-xs text-cocoa-600">มีหมายเหตุ</span>}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end sm:gap-2.5" onClick={(e) => e.stopPropagation()}>
          <span className="mr-1 font-cute text-xl font-bold text-cocoa-800">{money(o.total)}</span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-cream-300 bg-white px-3 py-1 text-sm font-medium text-cocoa-700">
            <span className={`h-2 w-2 rounded-full ${STATUS_DOT[o.status]}`} />
            {STATUS_LABEL[o.status]}
          </span>
          {o.has_slip ? (
            <button onClick={onSlip} className="btn-soft !px-3 !py-1.5 !text-sm">
              <Receipt className="h-4 w-4 text-cocoa-500" /> สลิป
            </button>
          ) : null}
          {historyMode ? (
            o.status === "delivered" && (
              <button disabled={busy} onClick={() => onStatus("ready")} className="btn-soft !px-3.5 !py-2 !text-sm">
                <RotateCcw className="h-3.5 w-3.5" /> ย้อนกลับคิว
              </button>
            )
          ) : nx ? (
            <button
              disabled={busy}
              onClick={() => onStatus(nx.to)}
              className={`${o.status === "awaiting_payment" ? "btn-soft" : "btn-primary"} !px-4 !py-2 !text-sm`}
            >
              {o.status === "slip_review" && <Check className="h-4 w-4" />}
              {nx.label}
            </button>
          ) : null}
          <button
            onClick={onToggle}
            className="inline-flex items-center gap-1 rounded-full px-3 py-2 text-sm font-medium text-cocoa-500 hover:bg-cream-100"
          >
            <span>{isOpen ? "ซ่อน" : "รายละเอียด"}</span>
            {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="border-t border-cream-200 bg-cream-50/70 px-4 py-4 sm:px-6 sm:py-5">
          <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
            <div className="space-y-3">
              <h4 className="font-cute text-sm font-bold text-cocoa-500">รายการที่ต้องทำ ({sum.totalCups} ถ้วย)</h4>
              {o.items.map((c, i) => (
                <div key={i} className="rounded-2xl border border-cream-300/80 bg-white px-4 py-3.5">
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <span className="rounded-lg bg-cream-200 px-2.5 py-0.5 text-sm font-bold text-cocoa-800">
                      {c.size} × {c.qty}
                    </span>
                    <span className="text-base font-semibold text-cocoa-800">
                      {c.fruits.join(" · ")}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-cocoa-600">
                    <span>กราโนล่า: <b className="text-cocoa-800">{c.granola}</b></span>
                    <span>แถม: น้ำผึ้ง {c.qty} กระปุก</span>
                    {c.addons.map((a, j) => (
                      <span key={j} className="font-semibold text-caramel-600">
                        + {a.name}{a.pick ? ` (${a.pick})` : ""}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
              {o.note && (
                <div className="rounded-2xl border border-cream-300 bg-white px-4 py-3 text-base text-cocoa-800">
                  <span className="font-semibold">หมายเหตุ:</span> {o.note}
                </div>
              )}
            </div>

            <div className="space-y-4">
              <div className="space-y-2 rounded-2xl border border-cream-300/80 bg-white p-4 text-base">
                <h4 className="font-cute text-sm font-bold text-cocoa-500">ข้อมูลผู้รับ & จัดส่ง</h4>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
                  <a href={`tel:${o.phone}`} className="inline-flex items-center gap-1.5 font-semibold text-cocoa-800 hover:underline">
                    <Phone className="h-4 w-4 text-cocoa-500" /> {o.phone}
                  </a>
                  {o.contact && (
                    o.contact_type === "IG" && igUrl(o.contact) ? (
                      <a
                        href={igUrl(o.contact)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full border border-cream-300 bg-cream-50 px-2.5 py-0.5 font-semibold text-caramel-600 hover:border-caramel-400"
                      >
                        <Instagram className="h-3.5 w-3.5" /> {o.contact}
                      </a>
                    ) : (
                      <span className="text-cocoa-500">{o.contact_type}: {o.contact}</span>
                    )
                  )}
                </div>
                <div className="pt-1 text-base font-semibold text-cocoa-800">{o.dorm}</div>
                <div className="text-sm text-cocoa-600">จุดนัดรับ: {o.spot}</div>
                {o.lat != null && o.lng != null && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    <a className="btn-soft btn-sm" target="_blank" href={mapsNav(o.lat, o.lng)}>
                      <Navigation className="h-3.5 w-3.5" /> นำทาง Google Maps
                    </a>
                    <a className="btn-soft btn-sm" target="_blank" href={mapsView(o.lat, o.lng)}>
                      <MapPin className="h-3.5 w-3.5" /> ดูหมุดแผนที่
                    </a>
                  </div>
                )}
              </div>

              <div className="space-y-3 rounded-2xl border border-cream-300/80 bg-white p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <button onClick={() => printOrder(o)} className="btn-soft btn-sm">
                    <Printer className="h-4 w-4" /> พิมพ์ใบแปะถุง
                  </button>
                  {o.status === "slip_review" && (
                    <button onClick={() => onStatus("awaiting_payment")} className="btn-soft btn-sm text-berry-700">
                      สลิปไม่ถูกต้อง
                    </button>
                  )}
                  {o.status !== "cancelled" && (
                    <button onClick={() => onStatus("cancelled")} className="ml-auto text-xs font-medium text-cocoa-400 hover:text-berry-600">
                      ยกเลิกออเดอร์
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 border-t border-cream-200 pt-3 text-xs">
                  <span className="mr-1 text-cocoa-400">สถานะ:</span>
                  {(["slip_review", "queued", "making", "ready", "delivered"] as OrderStatus[]).map((st) => (
                    <button key={st} onClick={() => onStatus(st)} className={`rounded-full px-3 py-1 font-semibold transition ${o.status === st ? "bg-caramel-500 text-white shadow-soft" : "border border-cream-300 bg-white text-cocoa-600 hover:bg-cream-50"}`}>
                      {STATUS_LABEL[st]}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
