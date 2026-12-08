import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { db, SLIP_DIR } from "@/lib/db";
import { getOrderByCode } from "@/lib/orders";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  const o = getOrderByCode(code);
  if (!o) return NextResponse.json({ error: "ไม่พบออเดอร์" }, { status: 404 });
  if (!["awaiting_payment", "slip_review"].includes(o.status))
    return NextResponse.json({ error: "ออเดอร์นี้ไม่รับสลิปแล้ว" }, { status: 400 });

  const { image } = (await req.json()) as { image?: string };
  const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(image ?? "");
  if (!m) return NextResponse.json({ error: "ไฟล์รูปไม่ถูกต้อง" }, { status: 400 });
  const buf = Buffer.from(m[2], "base64");
  if (buf.length > 4 * 1024 * 1024) return NextResponse.json({ error: "รูปใหญ่เกินไป (สูงสุด 4MB)" }, { status: 400 });

  fs.writeFileSync(path.join(SLIP_DIR, `${o.code}.img`), buf);
  fs.writeFileSync(path.join(SLIP_DIR, `${o.code}.type`), `image/${m[1]}`);
  db()
    .prepare("UPDATE orders SET has_slip = 1, status = 'slip_review', updated_at = ? WHERE id = ?")
    .run(new Date().toISOString(), o.id);
  return NextResponse.json({ ok: true });
}
