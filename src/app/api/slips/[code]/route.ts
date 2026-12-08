import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { SLIP_DIR } from "@/lib/db";
import { isAdmin, unauthorized } from "@/lib/auth";
import { getOrderByCode } from "@/lib/orders";

export const dynamic = "force-dynamic";

export async function GET(_: Request, ctx: { params: Promise<{ code: string }> }) {
  if (!(await isAdmin())) return unauthorized();
  const { code } = await ctx.params;
  if (!/^[A-Z0-9]+$/i.test(code)) return NextResponse.json({ error: "bad code" }, { status: 400 });
  const upper = code.toUpperCase();
  const file = path.join(SLIP_DIR, `${upper}.img`);
  if (!fs.existsSync(file)) {
    const o = getOrderByCode(upper);
    if (o && o.is_demo && o.has_slip) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="540" viewBox="0 0 420 540">
        <rect width="420" height="540" rx="24" fill="#FFFDF9"/>
        <rect x="16" y="16" width="388" height="508" rx="18" fill="none" stroke="#E8DBC5" stroke-width="2" stroke-dasharray="8 6"/>
        <circle cx="210" cy="110" r="36" fill="#456F52"/>
        <path d="M194 110l11 11 22-24" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
        <text x="210" y="178" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="bold" fill="#3A2214">โอนเงินสำเร็จ (ตัวอย่าง)</text>
        <text x="210" y="206" text-anchor="middle" font-family="sans-serif" font-size="14" fill="#8C6F5B">Demo PromptPay Transfer Slip</text>
        <line x1="48" y1="238" x2="372" y2="238" stroke="#E8DBC5" stroke-width="1.5"/>
        <text x="56" y="276" font-family="sans-serif" font-size="14" fill="#8C6F5B">ผู้รับเงิน</text>
        <text x="364" y="276" text-anchor="end" font-family="sans-serif" font-size="15" font-weight="bold" fill="#3A2214">yogreek._yogurt</text>
        <text x="56" y="314" font-family="sans-serif" font-size="14" fill="#8C6F5B">เลขออเดอร์</text>
        <text x="364" y="314" text-anchor="end" font-family="sans-serif" font-size="15" font-weight="bold" fill="#C45D32">${o.code}</text>
        <text x="56" y="352" font-family="sans-serif" font-size="14" fill="#8C6F5B">ผู้โอน</text>
        <text x="364" y="352" text-anchor="end" font-family="sans-serif" font-size="15" font-weight="bold" fill="#3A2214">${o.nickname.replace(/[<>&"]/g, "")}</text>
        <line x1="48" y1="384" x2="372" y2="384" stroke="#E8DBC5" stroke-width="1.5"/>
        <text x="210" y="424" text-anchor="middle" font-family="sans-serif" font-size="14" fill="#8C6F5B">จำนวนเงิน</text>
        <text x="210" y="470" text-anchor="middle" font-family="sans-serif" font-size="40" font-weight="bold" fill="#C45D32">${o.total}.00 ฿</text>
      </svg>`;
      return new NextResponse(svg, { headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "private, max-age=60" } });
    }
    return NextResponse.json({ error: "no slip" }, { status: 404 });
  }
  const type = fs.existsSync(file.replace(/\.img$/, ".type"))
    ? fs.readFileSync(file.replace(/\.img$/, ".type"), "utf8")
    : "image/jpeg";
  return new NextResponse(fs.readFileSync(file), { headers: { "Content-Type": type, "Cache-Control": "private, max-age=60" } });
}
