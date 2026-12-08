import { NextResponse } from "next/server";
import { isAdmin, unauthorized } from "@/lib/auth";
import { db } from "@/lib/db";
import { STATUS_LABEL, type OrderStatus } from "@/lib/shared";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, ctx: { params: Promise<{ code: string }> }) {
  if (!(await isAdmin())) return unauthorized();
  const { code } = await ctx.params;
  const body = (await req.json()) as { status?: OrderStatus; admin_note?: string };
  const now = new Date().toISOString();
  if (body.status) {
    if (!(body.status in STATUS_LABEL)) return NextResponse.json({ error: "bad status" }, { status: 400 });
    db().prepare("UPDATE orders SET status = ?, updated_at = ? WHERE code = ?").run(body.status, now, code.toUpperCase());
  }
  if (typeof body.admin_note === "string") {
    db().prepare("UPDATE orders SET admin_note = ?, updated_at = ? WHERE code = ?").run(body.admin_note.slice(0, 300), now, code.toUpperCase());
  }
  return NextResponse.json({ ok: true });
}
