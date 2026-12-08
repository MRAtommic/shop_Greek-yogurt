import { NextResponse } from "next/server";
import { db, getSettings, newOrderCode } from "@/lib/db";
import { listOrders, priceCups, ValidationError } from "@/lib/orders";
import { cupCount, haversineKm, slotMs, type CupInput } from "@/lib/shared";

export const dynamic = "force-dynamic";

const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

export async function GET(req: Request) {
  const phone = str(new URL(req.url).searchParams.get("phone"), 20).replace(/[\s-]/g, "");
  if (!/^0\d{8,9}$/.test(phone))
    return NextResponse.json({ error: "กรุณากรอกเบอร์โทร 9-10 หลักให้ถูกต้อง" }, { status: 400 });
  const rows = listOrders(
    "WHERE o.phone = ? AND o.is_demo = 0 ORDER BY o.created_at DESC LIMIT 10",
    phone
  );
  return NextResponse.json({
    orders: rows.map((o) => ({
      code: o.code,
      slot_date: o.slot_date,
      slot_time: o.slot_time,
      total: o.total,
      status: o.status,
      cups: cupCount(o.items),
    })),
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const s = getSettings();
    if (s.shop_open !== "1") throw new ValidationError(s.closed_message || "ร้านปิดรับออเดอร์ชั่วคราว");

    // slot
    const slot = db().prepare("SELECT * FROM slots WHERE id = ?").get(Number(body.slotId)) as
      | { id: number; date: string; time: string; open: number }
      | undefined;
    if (!slot || !slot.open) throw new ValidationError("รอบส่งนี้ปิดรับแล้ว กรุณาเลือกรอบใหม่");
    if (slotMs(slot.date, slot.time) <= Date.now()) throw new ValidationError("รอบส่งนี้เลยเวลาแล้ว กรุณาเลือกรอบใหม่");

    // customer
    const nickname = str(body.nickname, 40);
    const phone = str(body.phone, 20).replace(/[\s-]/g, "");
    if (!nickname) throw new ValidationError("กรุณากรอกชื่อเล่น");
    if (!/^0\d{8,9}$/.test(phone)) throw new ValidationError("เบอร์โทรไม่ถูกต้อง (เช่น 0812345678)");
    const dorm = str(body.dorm, 80);
    const spot = str(body.spot, 80);
    if (!dorm) throw new ValidationError("กรุณาระบุชื่อหอพัก/สถานที่");
    if (!spot) throw new ValidationError("กรุณาระบุจุดนัดรับ/เลขห้อง");
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0))
      throw new ValidationError("กรุณาปักหมุดที่อยู่จัดส่งบนแผนที่");
    const radius = Number(s.radius_km);
    if (radius > 0) {
      const d = haversineKm({ lat: Number(s.lat), lng: Number(s.lng) }, { lat, lng });
      if (d > radius) throw new ValidationError(`ตำแหน่งอยู่นอกพื้นที่จัดส่ง (ห่างร้าน ${d.toFixed(1)} กม. / ส่งได้ ${radius} กม.)`);
    }
    const contactType = ["IG", "Line"].includes(body.contactType) ? body.contactType : null;

    const { snaps, total } = priceCups(body.cups as CupInput[], Number(s.fruits_per_cup) || 3);

    const nowIso = new Date().toISOString();
    let code = newOrderCode();
    for (let i = 0; i < 5; i++) {
      const exists = db().prepare("SELECT 1 FROM orders WHERE code = ?").get(code);
      if (!exists) break;
      code = newOrderCode();
    }
    db()
      .prepare(
        `INSERT INTO orders(code,nickname,contact_type,contact,phone,dorm,spot,lat,lng,note,slot_id,items,total,status,has_slip,is_demo,created_at,updated_at)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,'awaiting_payment',0,0,?,?)`
      )
      .run(
        code, nickname, contactType, str(body.contact, 60) || null, phone, dorm, spot, lat, lng,
        str(body.note, 300) || null, slot.id, JSON.stringify(snaps), total, nowIso, nowIso
      );

    return NextResponse.json({ code, total });
  } catch (e) {
    if (e instanceof ValidationError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error(e);
    return NextResponse.json({ error: "เกิดข้อผิดพลาดของระบบ" }, { status: 500 });
  }
}
