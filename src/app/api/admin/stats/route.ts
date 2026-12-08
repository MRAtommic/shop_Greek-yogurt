import { NextResponse } from "next/server";
import { isAdmin, unauthorized } from "@/lib/auth";
import { db } from "@/lib/db";
import { listOrders } from "@/lib/orders";
import { addDays, bkk, cupCount } from "@/lib/shared";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdmin())) return unauthorized();
  const today = bkk().date;
  const monthStart = `${today.slice(0, 8)}01`;
  // counted as sales: paid-or-later (not awaiting payment, not cancelled, not demo)
  const orders = listOrders(
    "WHERE o.status NOT IN ('awaiting_payment','cancelled') AND o.is_demo = 0 AND s.date >= ? ORDER BY s.date",
    addDays(today, -60) < monthStart ? addDays(today, -60) : monthStart
  );

  const days: Record<string, { revenue: number; orders: number; cups: number }> = {};
  for (let i = 6; i >= 0; i--) days[addDays(today, -i)] = { revenue: 0, orders: 0, cups: 0 };

  let todayRev = 0, todayOrders = 0, todayCups = 0, monthRev = 0, monthOrders = 0, monthCups = 0;
  const fruit: Record<string, number> = {};
  const granola: Record<string, number> = {};
  const size: Record<string, number> = {};

  for (const o of orders) {
    const cups = cupCount(o.items);
    if (days[o.slot_date]) {
      days[o.slot_date].revenue += o.total;
      days[o.slot_date].orders += 1;
      days[o.slot_date].cups += cups;
    }
    if (o.slot_date === today) { todayRev += o.total; todayOrders += 1; todayCups += cups; }
    if (o.slot_date >= monthStart) {
      monthRev += o.total; monthOrders += 1; monthCups += cups;
      for (const c of o.items) {
        size[c.size] = (size[c.size] ?? 0) + c.qty;
        granola[c.granola] = (granola[c.granola] ?? 0) + c.qty;
        for (const f of c.fruits) fruit[f] = (fruit[f] ?? 0) + c.qty;
        for (const a of c.addons) if (a.pick) granola[a.pick] = (granola[a.pick] ?? 0) + c.qty;
      }
    }
  }
  const rank = (m: Record<string, number>) =>
    Object.entries(m).sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }));

  const pending = db().prepare("SELECT COUNT(*) AS c FROM orders WHERE status IN ('slip_review')").get() as { c: number };
  const demo = db().prepare("SELECT COUNT(*) AS c FROM orders WHERE is_demo = 1").get() as { c: number };

  return NextResponse.json({
    today: { revenue: todayRev, orders: todayOrders, cups: todayCups },
    month: { revenue: monthRev, orders: monthOrders, cups: monthCups },
    days: Object.entries(days).map(([date, v]) => ({ date, ...v })),
    topFruit: rank(fruit),
    topGranola: rank(granola),
    sizes: rank(size),
    pendingSlips: pending.c,
    demoCount: demo.c,
  });
}
