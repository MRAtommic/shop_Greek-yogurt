import { NextResponse } from "next/server";
import { db, getSettings, publicSettings } from "@/lib/db";
import { allItems } from "@/lib/orders";
import { addDays, bkk, slotMs } from "@/lib/shared";

export const dynamic = "force-dynamic";

export async function GET() {
  const s = getSettings();
  const now = bkk();
  const from = now.date;
  const to = addDays(from, 6);
  const slots = db()
    .prepare("SELECT id, date, time, open FROM slots WHERE date >= ? AND date <= ? ORDER BY date, time")
    .all(from, to) as { id: number; date: string; time: string; open: number }[];
  const nowMs = Date.now();

  const dates: { date: string; slots: { id: number; time: string; open: boolean }[] }[] = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(from, i);
    dates.push({
      date,
      slots: slots
        .filter((x) => x.date === date)
        .map((x) => ({ id: x.id, time: x.time, open: !!x.open && slotMs(x.date, x.time) > nowMs })),
    });
  }

  return NextResponse.json({
    settings: publicSettings(s),
    items: allItems(),
    dates,
    today: now.date,
    now: nowMs,
  });
}
