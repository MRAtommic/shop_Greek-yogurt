import { NextResponse } from "next/server";
import { isAdmin, unauthorized } from "@/lib/auth";
import { db } from "@/lib/db";
import { addDays, bkk } from "@/lib/shared";

export const dynamic = "force-dynamic";

const validDate = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);
const validTime = (t: unknown): t is string => typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

export async function GET() {
  if (!(await isAdmin())) return unauthorized();
  const from = addDays(bkk().date, -1);
  const slots = db()
    .prepare(
      `SELECT s.id, s.date, s.time, s.open, s.is_demo,
        (SELECT COUNT(*) FROM orders o WHERE o.slot_id = s.id AND o.status != 'cancelled') AS orders
       FROM slots s WHERE s.date >= ? ORDER BY s.date, s.time`
    )
    .all(from);
  return NextResponse.json({ slots, today: bkk().date });
}

/** body: {date, time} | {date, times:[...]} | {copyFrom, copyTo} */
export async function POST(req: Request) {
  if (!(await isAdmin())) return unauthorized();
  const b = (await req.json()) as { date?: string; time?: string; times?: string[]; copyFrom?: string; copyTo?: string };
  const ins = db().prepare("INSERT OR IGNORE INTO slots(date,time,open,is_demo) VALUES(?,?,1,0)");
  if (b.copyFrom && b.copyTo) {
    if (!validDate(b.copyFrom) || !validDate(b.copyTo)) return NextResponse.json({ error: "วันที่ไม่ถูกต้อง" }, { status: 400 });
    const src = db().prepare("SELECT time FROM slots WHERE date=?").all(b.copyFrom) as { time: string }[];
    for (const r of src) ins.run(b.copyTo, r.time);
    return NextResponse.json({ ok: true, copied: src.length });
  }
  if (!validDate(b.date)) return NextResponse.json({ error: "วันที่ไม่ถูกต้อง" }, { status: 400 });
  const times = b.times ?? (b.time ? [b.time] : []);
  if (!times.length || !times.every(validTime)) return NextResponse.json({ error: "เวลาไม่ถูกต้อง" }, { status: 400 });
  for (const t of times) ins.run(b.date, t);
  return NextResponse.json({ ok: true });
}

export async function PUT(req: Request) {
  if (!(await isAdmin())) return unauthorized();
  const b = (await req.json()) as { id?: number; open?: boolean; time?: string };
  if (!b.id) return NextResponse.json({ error: "no id" }, { status: 400 });
  if (typeof b.open === "boolean") db().prepare("UPDATE slots SET open=? WHERE id=?").run(b.open ? 1 : 0, b.id);
  if (b.time !== undefined) {
    if (!validTime(b.time)) return NextResponse.json({ error: "เวลาไม่ถูกต้อง" }, { status: 400 });
    try {
      db().prepare("UPDATE slots SET time=? WHERE id=?").run(b.time, b.id);
    } catch {
      return NextResponse.json({ error: "มีรอบเวลานี้อยู่แล้ว" }, { status: 400 });
    }
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!(await isAdmin())) return unauthorized();
  const id = Number(new URL(req.url).searchParams.get("id"));
  const used = db().prepare("SELECT COUNT(*) AS c FROM orders WHERE slot_id=? AND status != 'cancelled'").get(id) as { c: number };
  if (used.c > 0) return NextResponse.json({ error: "รอบนี้มีออเดอร์อยู่ ลบไม่ได้ (ปิดรับแทนได้)" }, { status: 400 });
  db().prepare("DELETE FROM orders WHERE slot_id=?").run(id);
  db().prepare("DELETE FROM slots WHERE id=?").run(id);
  return NextResponse.json({ ok: true });
}
