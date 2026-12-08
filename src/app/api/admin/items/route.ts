import { NextResponse } from "next/server";
import { isAdmin, unauthorized } from "@/lib/auth";
import { db } from "@/lib/db";
import { allItems } from "@/lib/orders";

export const dynamic = "force-dynamic";

const KINDS = ["size", "fruit", "granola", "addon"];

type Body = {
  id?: number; kind?: string; name?: string; emoji?: string; price?: number; available?: number;
  sort?: number; pick_from?: string | null; grams?: number | null; note?: string | null; image?: string | null;
};

export async function GET() {
  if (!(await isAdmin())) return unauthorized();
  return NextResponse.json({ items: allItems() });
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return unauthorized();
  const b = (await req.json()) as Body;
  if (!b.kind || !KINDS.includes(b.kind) || !b.name?.trim())
    return NextResponse.json({ error: "ข้อมูลไม่ครบ" }, { status: 400 });
  const maxSort = (db().prepare("SELECT COALESCE(MAX(sort),0) AS m FROM items WHERE kind=?").get(b.kind) as { m: number }).m;
  db()
    .prepare("INSERT INTO items(kind,name,emoji,price,available,sort,image,pick_from,grams,note) VALUES(?,?,?,?,1,?,?,?,?,?)")
    .run(b.kind, b.name.trim().slice(0, 60), (b.emoji ?? "").slice(0, 8), Math.max(0, Math.floor(Number(b.price) || 0)),
      maxSort + 1, b.image ?? null, b.pick_from ?? null, b.grams ?? null, b.note ?? null);
  return NextResponse.json({ ok: true });
}

export async function PUT(req: Request) {
  if (!(await isAdmin())) return unauthorized();
  const b = (await req.json()) as Body;
  if (!b.id) return NextResponse.json({ error: "no id" }, { status: 400 });
  const cur = db().prepare("SELECT * FROM items WHERE id=?").get(b.id) as Body | undefined;
  if (!cur) return NextResponse.json({ error: "not found" }, { status: 404 });
  db()
    .prepare("UPDATE items SET name=?, emoji=?, price=?, available=?, sort=?, pick_from=?, grams=?, note=? WHERE id=?")
    .run(
      (b.name ?? cur.name)!.trim().slice(0, 60),
      b.emoji ?? cur.emoji ?? "",
      Math.max(0, Math.floor(Number(b.price ?? cur.price) || 0)),
      b.available === undefined ? cur.available! : b.available ? 1 : 0,
      b.sort ?? cur.sort ?? 0,
      b.pick_from === undefined ? cur.pick_from ?? null : b.pick_from,
      b.grams === undefined ? cur.grams ?? null : b.grams,
      b.note === undefined ? cur.note ?? null : b.note,
      b.id
    );
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!(await isAdmin())) return unauthorized();
  const id = Number(new URL(req.url).searchParams.get("id"));
  db().prepare("DELETE FROM items WHERE id=?").run(id);
  return NextResponse.json({ ok: true });
}
