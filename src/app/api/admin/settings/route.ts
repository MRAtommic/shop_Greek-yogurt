import { NextResponse } from "next/server";
import { isAdmin, unauthorized } from "@/lib/auth";
import { getSettings, setSetting } from "@/lib/db";

export const dynamic = "force-dynamic";

const EDITABLE = [
  "shop_name", "shop_handle", "shop_tagline", "announcement", "shop_open", "closed_message",
  "promptpay_id", "promptpay_name", "lat", "lng", "radius_km", "dorms", "fruits_per_cup", "google_maps_key",
] as const;

export async function GET() {
  if (!(await isAdmin())) return unauthorized();
  const { admin_pin: _p, auth_secret: _s, ...rest } = getSettings();
  void _p; void _s;
  return NextResponse.json({ settings: rest });
}

export async function PUT(req: Request) {
  if (!(await isAdmin())) return unauthorized();
  const b = (await req.json()) as Record<string, unknown>;
  for (const k of EDITABLE) {
    if (b[k] === undefined) continue;
    let v = String(b[k]);
    if (k === "shop_open") v = b[k] === true || v === "1" || v === "true" ? "1" : "0";
    if (k === "promptpay_id") {
      v = v.replace(/[^0-9]/g, "");
      if (!/^(\d{10}|\d{13})$/.test(v)) return NextResponse.json({ error: "เลขพร้อมเพย์ต้องเป็นเบอร์โทร 10 หลัก หรือเลขบัตรประชาชน 13 หลัก" }, { status: 400 });
    }
    if (k === "dorms") {
      try {
        const arr = JSON.parse(v);
        if (!Array.isArray(arr)) throw new Error();
      } catch {
        return NextResponse.json({ error: "รายการหอพักไม่ถูกต้อง" }, { status: 400 });
      }
    }
    setSetting(k, v);
  }
  if (typeof b.new_pin === "string" && b.new_pin) {
    if (b.new_pin.length < 4 || b.new_pin.length > 32)
      return NextResponse.json({ error: "รหัสผ่านต้องยาว 4-32 ตัวอักษร" }, { status: 400 });
    setSetting("admin_pin", b.new_pin);
  }
  return NextResponse.json({ ok: true });
}
