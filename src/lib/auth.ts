import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSettings } from "./db";

const COOKIE = "yg_admin";
const WEEK = 7 * 24 * 3600;

function sign(payload: string, secret: string) {
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

export function makeToken() {
  const secret = getSettings().auth_secret;
  const exp = Math.floor(Date.now() / 1000) + WEEK;
  return `${exp}.${sign(String(exp), secret)}`;
}

export async function setAdminCookie() {
  const jar = await cookies();
  jar.set(COOKIE, makeToken(), { httpOnly: true, sameSite: "lax", path: "/", maxAge: WEEK });
}

export async function clearAdminCookie() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

export async function isAdmin(): Promise<boolean> {
  const jar = await cookies();
  const tok = jar.get(COOKIE)?.value;
  if (!tok) return false;
  const [exp, sig] = tok.split(".");
  if (!exp || !sig) return false;
  if (Number(exp) < Date.now() / 1000) return false;
  const expected = sign(exp, getSettings().auth_secret);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function unauthorized() {
  return NextResponse.json({ error: "unauthorized" }, { status: 401 });
}

export function pinMatches(input: string) {
  const pin = getSettings().admin_pin ?? "";
  const a = Buffer.from(String(input));
  const b = Buffer.from(pin);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
