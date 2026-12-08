import { NextResponse } from "next/server";
import { clearAdminCookie, isAdmin, pinMatches, setAdminCookie } from "@/lib/auth";
import { getSettings } from "@/lib/db";

export const dynamic = "force-dynamic";

type G = typeof globalThis & { __yg_fail?: { n: number; until: number } };
const g = globalThis as G;

export async function GET() {
  const ok = await isAdmin();
  return NextResponse.json({ authed: ok, defaultPin: ok ? getSettings().admin_pin === "1234" : false });
}

export async function POST(req: Request) {
  const fail = (g.__yg_fail ??= { n: 0, until: 0 });
  if (Date.now() < fail.until)
    return NextResponse.json({ error: "ลองผิดหลายครั้ง กรุณารอสักครู่แล้วลองใหม่" }, { status: 429 });
  const { pin } = (await req.json()) as { pin?: string };
  if (!pin || !pinMatches(pin)) {
    fail.n += 1;
    if (fail.n >= 5) {
      fail.until = Date.now() + 60_000;
      fail.n = 0;
    }
    return NextResponse.json({ error: "PIN ไม่ถูกต้อง" }, { status: 401 });
  }
  fail.n = 0;
  await setAdminCookie();
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  await clearAdminCookie();
  return NextResponse.json({ ok: true });
}
