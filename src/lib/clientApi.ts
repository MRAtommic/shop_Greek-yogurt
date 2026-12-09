import { assetPath } from "./shared";
import { HAS_SUPABASE, staticRequest, staticSlipSrc } from "./clientStore";

export const IS_STATIC = process.env.NEXT_PUBLIC_STATIC === "true";
export const USE_CLOUD = IS_STATIC || HAS_SUPABASE;
export const CLOUD_SYNCED = !IS_STATIC || HAS_SUPABASE;

export async function clientApi<T = unknown>(
  path: string,
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" = "GET",
  body?: unknown
): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  if (USE_CLOUD) {
    return staticRequest(path, method, body) as Promise<{ ok: boolean; status: number; data: T & { error?: string } }>;
  }
  const r = await fetch(assetPath(path), {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  let data = {} as T & { error?: string };
  try {
    data = await r.json();
  } catch { /* empty */ }
  return { ok: r.ok, status: r.status, data };
}

export async function resolveSlipSrc(code: string): Promise<string> {
  if (USE_CLOUD) {
    return (await staticSlipSrc(code)) ?? "";
  }
  return assetPath(`/api/slips/${code}`);
}
