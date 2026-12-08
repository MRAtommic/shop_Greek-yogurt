import generatePayload from "promptpay-qr";
import QRCode from "qrcode";

/** Build a PromptPay QR (data URL) with the amount locked. */
export async function promptPayQr(id: string, amount: number) {
  const payload = generatePayload(id.replace(/[^0-9]/g, ""), { amount: Number(amount.toFixed(2)) });
  return QRCode.toDataURL(payload, {
    margin: 1,
    width: 520,
    errorCorrectionLevel: "M",
    color: { dark: "#1c3d6e", light: "#ffffff" },
  });
}
