import type { Metadata, Viewport } from "next";
import { Anuphan, Mali } from "next/font/google";
import "./globals.css";

const anuphan = Anuphan({
  subsets: ["thai", "latin"],
  variable: "--font-anuphan",
  display: "swap",
});
const mali = Mali({
  subsets: ["thai", "latin"],
  weight: ["500", "600", "700"],
  variable: "--font-mali",
  display: "swap",
});

export const metadata: Metadata = {
  title: "กรีกโยเกิร์ต · @yogreek._yogurt",
  description: "สั่งกรีกโยเกิร์ตโฮมเมด เลือกผลไม้ 3 อย่าง กราโนล่า 1 อย่าง ส่งฟรีทุกหอ",
  appleWebApp: {
    capable: true,
    title: "กรีกโยเกิร์ต",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#fbf6ee",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th" className={`${anuphan.variable} ${mali.variable}`}>
      <body className="font-sans">{children}</body>
    </html>
  );
}
