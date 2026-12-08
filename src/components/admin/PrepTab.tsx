"use client";

import { useMemo } from "react";
import { bkk, cupCount, slotMs, thaiDate, type OrderRow } from "@/lib/shared";

type Agg = {
  cups: number;
  orders: number;
  yogurtG: number;
  sizes: Record<string, number>;
  fruits: Record<string, number>;
  granola: Record<string, number>;
  dorms: Record<string, number>;
};

const empty = (): Agg => ({ cups: 0, orders: 0, yogurtG: 0, sizes: {}, fruits: {}, granola: {}, dorms: {} });

function add(a: Agg, o: OrderRow) {
  a.orders += 1;
  a.cups += cupCount(o.items);
  a.dorms[o.dorm] = (a.dorms[o.dorm] ?? 0) + cupCount(o.items);
  for (const c of o.items) {
    a.yogurtG += (c.grams ?? 0) * c.qty;
    a.sizes[c.size] = (a.sizes[c.size] ?? 0) + c.qty;
    a.granola[c.granola] = (a.granola[c.granola] ?? 0) + c.qty;
    for (const f of c.fruits) a.fruits[f] = (a.fruits[f] ?? 0) + c.qty;
    for (const ad of c.addons) if (ad.pick) a.granola[ad.pick] = (a.granola[ad.pick] ?? 0) + c.qty;
  }
}

export default function PrepTab({ orders }: { orders: OrderRow[] }) {
  const prep = orders.filter((o) => ["slip_review", "queued", "making"].includes(o.status));

  const { groups, total } = useMemo(() => {
    const m = new Map<number, { date: string; time: string; agg: Agg }>();
    const total = empty();
    for (const o of prep) {
      let g = m.get(o.slot_id);
      if (!g) { g = { date: o.slot_date, time: o.slot_time, agg: empty() }; m.set(o.slot_id, g); }
      add(g.agg, o);
      add(total, o);
    }
    return { groups: [...m.values()].sort((a, b) => slotMs(a.date, a.time) - slotMs(b.date, b.time)), total };
  }, [prep]);

  if (!groups.length)
    return <div className="card p-12 text-center text-cocoa-400">ยังไม่มีวัตถุดิบที่ต้องเตรียม</div>;

  const today = bkk().date;
  return (
    <div className="space-y-5">
      <p className="text-sm text-cocoa-500">นับเฉพาะออเดอร์ที่ยังไม่ทำเสร็จ (รอตรวจสลิป / รอทำ / กำลังทำ) — ออเดอร์ที่ยังไม่โอนไม่รวม</p>
      <div className="grid gap-5 md:grid-cols-2">
        {groups.map((g) => <Card key={`${g.date}${g.time}`} title={`รอบ ${g.time} น.`} sub={thaiDate(g.date, today)} agg={g.agg} />)}
      </div>
      <Card title="รวมทุกรอบ" sub="ที่ต้องเตรียมทั้งหมด" agg={total} highlight />
    </div>
  );
}

function Card({ title, sub, agg, highlight }: { title: string; sub: string; agg: Agg; highlight?: boolean }) {
  const list = (m: Record<string, number>) => Object.entries(m).sort((a, b) => b[1] - a[1]);
  return (
    <div className="card overflow-hidden">
      <div className={`flex items-center justify-between border-b border-cream-300/80 px-5 py-4 sm:px-6 ${highlight ? "bg-cocoa-800 text-white" : "bg-cream-50 text-cocoa-800"}`}>
        <div>
          <div className="font-cute text-xl font-bold">{title}</div>
          <div className={`text-sm ${highlight ? "text-white/75" : "text-cocoa-500"}`}>{sub}</div>
        </div>
        <div className="text-right text-base font-bold">{agg.orders} ออเดอร์<br />{agg.cups} ถ้วย</div>
      </div>
      <div className="grid gap-5 p-5 text-base sm:grid-cols-2 sm:p-6">
        <Block t="ถ้วย / กรีกโยเกิร์ต">
          {list(agg.sizes).map(([n, c]) => <Li key={n} k={n} v={`${c} ถ้วย`} />)}
          <Li k="กรีกรวม" v={`${(agg.yogurtG / 1000).toFixed(2)} กก. (${agg.yogurtG} ก.)`} />
          <Li k="น้ำผึ้ง" v={`${agg.cups} กระปุก`} />
        </Block>
        <Block t="ผลไม้ (จำนวนที่ใส่)">
          {list(agg.fruits).map(([n, c]) => <Li key={n} k={n} v={`${c} ที่`} />)}
        </Block>
        <Block t="กราโนล่า">
          {list(agg.granola).map(([n, c]) => <Li key={n} k={n} v={`${c} ที่`} />)}
        </Block>
        <Block t="แยกตามหอพัก">
          {list(agg.dorms).map(([n, c]) => <Li key={n} k={n} v={`${c} ถ้วย`} />)}
        </Block>
      </div>
    </div>
  );
}

const Block = ({ t, children }: { t: string; children: React.ReactNode }) => (
  <div><div className="mb-2 font-cute text-sm font-bold text-cocoa-500">{t}</div><div className="space-y-1.5">{children}</div></div>
);
const Li = ({ k, v }: { k: string; v: string }) => (
  <div className="flex justify-between gap-3 border-b border-dashed border-cream-200 pb-1.5 text-sm last:border-0 sm:text-base"><span className="text-cocoa-600">{k}</span><span className="font-semibold text-cocoa-800">{v}</span></div>
);
