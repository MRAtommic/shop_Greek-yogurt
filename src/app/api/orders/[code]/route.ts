import { NextResponse } from "next/server";
import { getOrderByCode } from "@/lib/orders";
import { getSettings } from "@/lib/db";
import { promptPayQr } from "@/lib/promptpay";

export const dynamic = "force-dynamic";

export async function GET(_: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  const o = getOrderByCode(code);
  if (!o) return NextResponse.json({ error: "ไม่พบออเดอร์" }, { status: 404 });
  const s = getSettings();
  let qr: string | null = null;
  if (o.status === "awaiting_payment" || o.status === "slip_review") {
    qr = await promptPayQr(s.promptpay_id, o.total);
  }
  // do not leak internal notes
  const { admin_note: _a, ...safe } = o;
  void _a;
  return NextResponse.json({
    order: safe,
    qr,
    promptpay_name: s.promptpay_name,
    promptpay_id_masked: s.promptpay_id.replace(/(\d{3})\d+(\d{3})$/, "$1-xxx-$2"),
    shop_handle: s.shop_handle,
    now: Date.now(),
  });
}
