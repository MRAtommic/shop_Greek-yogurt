import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { isAdmin, unauthorized } from "@/lib/auth";
import { db, SLIP_DIR } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST() {
  if (!(await isAdmin())) return unauthorized();
  const codes = db().prepare("SELECT code FROM orders WHERE is_demo = 1").all() as { code: string }[];
  for (const c of codes) {
    for (const ext of ["img", "type"]) fs.rmSync(path.join(SLIP_DIR, `${c.code}.${ext}`), { force: true });
  }
  db().prepare("DELETE FROM orders WHERE is_demo = 1").run();
  db()
    .prepare("DELETE FROM slots WHERE is_demo = 1 AND id NOT IN (SELECT slot_id FROM orders)")
    .run();
  return NextResponse.json({ ok: true });
}
