import { NextResponse } from "next/server";
import { isAdmin, unauthorized } from "@/lib/auth";
import { listOrders } from "@/lib/orders";
import { getSettings } from "@/lib/db";
import { bkk, addDays } from "@/lib/shared";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!(await isAdmin())) return unauthorized();
  const scope = new URL(req.url).searchParams.get("scope") ?? "active";
  let orders;
  if (scope === "active") {
    orders = listOrders(
      "WHERE o.status IN ('awaiting_payment','slip_review','queued','making','ready') ORDER BY s.date, s.time, o.created_at"
    );
  } else {
    const since = addDays(bkk().date, -14);
    orders = listOrders(
      "WHERE o.status IN ('delivered','cancelled') AND s.date >= ? ORDER BY s.date DESC, s.time DESC, o.created_at DESC",
      since
    );
  }
  const s = getSettings();
  return NextResponse.json({
    orders,
    now: Date.now(),
    shopOpen: s.shop_open === "1",
    shop: { lat: Number(s.lat) || 13.7563, lng: Number(s.lng) || 100.5018 },
  });
}
