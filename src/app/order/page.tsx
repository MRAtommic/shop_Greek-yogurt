"use client";

import NextImage from "next/image";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check, Copy, Download, Instagram, Paperclip, Search } from "lucide-react";
import {
  assetPath,
  igUrl,
  STATUS_FLOW,
  STATUS_LABEL,
  money,
  thaiDate,
  type OrderRow,
} from "@/lib/shared";
import { clientApi } from "@/lib/clientApi";

type Resp = {
  order: Omit<OrderRow, "admin_note">;
  qr: string | null;
  promptpay_name: string;
  promptpay_id_masked: string;
  shop_handle: string;
};

async function compress(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  const img = await new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = url;
  });
  const max = 900;
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  return c.toDataURL("image/jpeg", 0.75);
}

export default function OrderPage() {
  return (
    <Suspense fallback={<Shell><div className="p-10 text-center font-cute text-cocoa-500">กำลังโหลด…</div></Shell>}>
      <OrderInner />
    </Suspense>
  );
}

function OrderInner() {
  const sp = useSearchParams();
  const code = (sp.get("code") ?? "").trim().toUpperCase();
  const [data, setData] = useState<Resp | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showQrMore, setShowQrMore] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    if (!code) { setNotFound(true); return; }
    const r = await clientApi<Resp>(`/api/orders/${encodeURIComponent(code)}`);
    if (r.status === 404) return setNotFound(true);
    if (r.ok) setData(r.data);
  }, [code]);

  useEffect(() => {
    load();
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, [load]);

  async function onFile(f: File | undefined) {
    if (!f || !code) return;
    setMsg("");
    setUploading(true);
    try {
      const image = await compress(f);
      setPreview(image);
      const r = await clientApi(`/api/orders/${encodeURIComponent(code)}/slip`, "POST", { image });
      if (!r.ok) setMsg(r.data.error ?? "ส่งสลิปไม่สำเร็จ");
      else await load();
    } catch {
      setMsg("อ่านรูปไม่ได้ ลองรูปอื่นนะคะ");
    } finally {
      setUploading(false);
    }
  }

  function copyLink() {
    navigator.clipboard?.writeText(window.location.href).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  function downloadQr() {
    if (!data?.qr) return;
    const a = document.createElement("a");
    a.href = data.qr;
    a.download = `promptpay-${code}.png`;
    a.click();
  }

  if (notFound)
    return (
      <Shell>
        <div className="card p-10 text-center">
          <Search className="mx-auto mb-3 h-8 w-8 text-cocoa-400" />
          <p className="font-cute text-lg font-semibold">ไม่พบออเดอร์ {code}</p>
          <Link href="/" className="btn-primary mt-5">กลับหน้าร้าน</Link>
        </div>
      </Shell>
    );
  if (!data) return <Shell><div className="p-10 text-center font-cute text-cocoa-500">กำลังโหลด…</div></Shell>;

  const o = data.order;
  const cancelled = o.status === "cancelled";
  const stepIdx = o.status === "awaiting_payment" ? -1 : STATUS_FLOW.indexOf(o.status);
  const awaitingPay = o.status === "awaiting_payment";
  const slipReview = o.status === "slip_review";

  return (
    <Shell>
      <div className="mb-5 text-center">
        <p className="text-xs font-semibold tracking-widest text-cocoa-400">เลขออเดอร์</p>
        <h1 className="font-cute text-4xl font-bold tracking-wider text-caramel-600">{o.code}</h1>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
          <button onClick={copyLink} className="btn-soft btn-sm">
            {copied ? <Check className="h-3.5 w-3.5 text-sage-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "คัดลอกลิงก์แล้ว" : "คัดลอกลิงก์เช็กสถานะ"}
          </button>
        </div>
        <p className="mt-2 text-xs text-cocoa-400">กลับมาดูออเดอร์ได้ทุกเมื่อจากปุ่ม &quot;เช็กออเดอร์&quot; หน้าแรก (ใช้เลขออเดอร์หรือเบอร์โทร)</p>
      </div>

      <div className="card mb-5 p-5">
        {cancelled ? (
          <p className="text-center font-cute text-lg font-semibold text-berry-700">ออเดอร์นี้ถูกยกเลิก — ทักร้านได้ที่ IG {data.shop_handle}</p>
        ) : (
          <>
            <div className="mb-4 text-center">
              <span className="inline-block rounded-full bg-caramel-500 px-5 py-1.5 font-cute text-base font-semibold text-white">
                {STATUS_LABEL[o.status]}
              </span>
              <p className="mt-2 text-sm text-cocoa-500">{statusHint(o.status)}</p>
            </div>
            <ol className="grid grid-cols-5 items-start gap-1 sm:gap-2">
              {STATUS_FLOW.map((st, i) => (
                <li key={st} className="flex flex-col items-center text-center">
                  <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold sm:h-8 sm:w-8 ${i <= stepIdx ? "bg-cocoa-800 text-white" : "bg-cream-200 text-cocoa-400"} ${i === stepIdx ? "ring-4 ring-cream-200" : ""}`}>
                    {i < stepIdx ? <Check className="h-3.5 w-3.5" /> : i + 1}
                  </span>
                  <span className={`mt-1.5 text-[10px] leading-tight sm:text-xs ${i <= stepIdx ? "font-semibold text-cocoa-800" : "text-cocoa-400"}`}>{STATUS_LABEL[st]}</span>
                </li>
              ))}
            </ol>
          </>
        )}
      </div>

      {awaitingPay && (
        <div className="card mb-5 overflow-hidden">
          <div className="bg-[#1c3d6e] px-5 py-3 text-center font-cute font-semibold text-white">โอนผ่านพร้อมเพย์ (PromptPay)</div>
          <div className="p-5 text-center">
            {data.qr && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={data.qr} alt="PromptPay QR" className="mx-auto w-64 max-w-full rounded-2xl border border-cream-300 bg-white p-2" />
            )}
            <p className="mt-3 font-cute text-4xl font-bold text-caramel-600">{money(o.total)}</p>
            <p className="text-xs text-cocoa-400">ยอดถูกล็อกใน QR แล้ว สแกนแล้วโอนได้เลย</p>
            <p className="mt-2 text-sm text-cocoa-500">{data.promptpay_name} · {data.promptpay_id_masked}</p>
            <button onClick={downloadQr} className="btn-soft btn-sm mt-3">
              <Download className="h-3.5 w-3.5" /> บันทึกรูป QR
            </button>

            <div className="mt-5 border-t border-dashed border-cream-300 pt-5">
              <p className="mb-3 font-cute font-semibold">โอนเสร็จแล้ว แนบสลิปตรงนี้เลย</p>
              {preview && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt="slip" className="mx-auto mb-3 max-h-56 rounded-xl border border-cream-300" />
              )}
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
              <button onClick={() => fileRef.current?.click()} disabled={uploading} className="btn-primary w-full !py-3 sm:w-auto sm:!px-6">
                <Paperclip className="h-4 w-4" />
                {uploading ? "กำลังส่ง…" : "แนบสลิปการโอน"}
              </button>
              {msg && <p className="mt-2 text-xs text-berry-700">{msg}</p>}
            </div>
          </div>
        </div>
      )}

      {slipReview && (
        <div className="card mb-5 p-5 text-center">
          <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-sage-100 text-sage-700">
            <Check className="h-5 w-5" />
          </div>
          <p className="font-cute text-lg font-bold text-cocoa-800">ได้รับสลิปเรียบร้อยแล้ว</p>
          <p className="mt-1 text-sm text-cocoa-500">ร้านกำลังตรวจสอบยอดเงิน ({money(o.total)}) รอสักครู่นะคะ</p>
          {preview && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="slip" className="mx-auto mt-4 max-h-56 rounded-xl border border-cream-300" />
          )}
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button onClick={() => fileRef.current?.click()} disabled={uploading} className="btn-soft btn-sm">
              <Paperclip className="h-3.5 w-3.5" />
              {uploading ? "กำลังส่ง…" : "ส่งสลิปใหม่ (กรณีส่งผิด)"}
            </button>
            <button onClick={() => setShowQrMore((v) => !v)} className="btn-soft btn-sm">
              {showQrMore ? "ซ่อน QR" : "ดู QR พร้อมเพย์"}
            </button>
          </div>
          {msg && <p className="mt-2 text-xs text-berry-700">{msg}</p>}
          {showQrMore && data.qr && (
            <div className="mt-4 border-t border-dashed border-cream-200 pt-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={data.qr} alt="PromptPay QR" className="mx-auto w-52 max-w-full rounded-2xl border border-cream-300 bg-white p-2" />
              <p className="mt-2 text-xs text-cocoa-500">{data.promptpay_name} · {data.promptpay_id_masked}</p>
            </div>
          )}
        </div>
      )}

      <div className="card mb-5 p-5 text-sm">
        <h3 className="mb-3 font-cute text-lg font-semibold">รายการสั่งซื้อ</h3>
        <div className="divide-y divide-dashed divide-cream-300">
          {o.items.map((c, i) => (
            <div key={i} className="flex justify-between gap-3 py-2.5">
              <div>
                <div className="font-semibold">{c.size} × {c.qty}</div>
                <div className="text-cocoa-500">{groupFruit(c.fruits)}</div>
                <div className="text-cocoa-500">กราโนล่า: {c.granola}</div>
                {c.addons.map((a, j) => <div key={j} className="text-honey-600">+ {a.name}{a.pick ? ` (${a.pick})` : ""}</div>)}
              </div>
              <div className="font-cute font-bold">{money(c.unit * c.qty)}</div>
            </div>
          ))}
        </div>
        <div className="mt-3 flex justify-between border-t border-cream-300 pt-3 font-cute text-lg font-bold">
          <span>รวม (ส่งฟรี)</span><span className="text-caramel-600">{money(o.total)}</span>
        </div>
      </div>

      <div className="card mb-8 space-y-1.5 p-5 text-sm">
        <h3 className="mb-2 font-cute text-lg font-semibold">การจัดส่ง</h3>
        <KV k="รอบส่ง" v={`${thaiDate(o.slot_date)} · ${o.slot_time} น.`} />
        <KV k="ผู้รับ" v={`${o.nickname} · ${o.phone}`} />
        <KV k="สถานที่" v={`${o.dorm} · ${o.spot}`} />
        {o.note && <KV k="หมายเหตุ" v={o.note} />}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Link href="/" className="btn-soft">← กลับหน้าร้าน</Link>
        {igUrl(data.shop_handle) && (
          <a href={igUrl(data.shop_handle)} target="_blank" rel="noreferrer" className="btn-soft">
            <Instagram className="h-4 w-4" /> ทักร้านทาง IG
          </a>
        )}
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-cream-100">
      <header className="border-b border-cream-300/70 bg-cream-50/95">
        <div className="mx-auto flex max-w-xl items-center gap-2.5 px-4 py-3">
          <Link href="/" className="flex items-center gap-2.5">
            <NextImage
              src={assetPath("/images/shop-logo.png")}
              alt="กรีกโยเกิร์ต"
              width={40}
              height={40}
              className="h-10 w-10 rounded-full object-cover shadow-soft ring-1 ring-cream-300"
            />
            <span className="font-cute text-lg font-bold text-cocoa-800">กรีกโยเกิร์ต</span>
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-xl px-4 py-8">{children}</main>
    </div>
  );
}

function KV({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex gap-3"><span className="w-16 shrink-0 text-cocoa-400">{k}</span><span className="font-medium">{v}</span></div>
  );
}

function groupFruit(f: string[]) {
  const m = new Map<string, number>();
  f.forEach((x) => m.set(x, (m.get(x) ?? 0) + 1));
  return "ผลไม้: " + [...m].map(([n, c]) => (c > 1 ? `${n} ×${c}` : n)).join(", ");
}

function statusHint(s: string) {
  switch (s) {
    case "awaiting_payment": return "สแกน QR เพื่อโอนเงิน แล้วแนบสลิปด้านล่างนะคะ";
    case "slip_review": return "ร้านกำลังตรวจสอบสลิปของคุณ";
    case "queued": return "ชำระเงินเรียบร้อย ร้านรับออเดอร์แล้ว รอคิวทำค่ะ";
    case "making": return "กำลังทำกรีกโยเกิร์ตให้อยู่นะคะ";
    case "ready": return "เตรียมเสร็จแล้ว รอไรเดอร์ออกส่งตามรอบ";
    case "delivered": return "ส่งเรียบร้อย ขอบคุณที่อุดหนุนนะคะ";
    default: return "";
  }
}
