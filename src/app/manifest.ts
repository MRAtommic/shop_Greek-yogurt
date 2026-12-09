import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  return {
    name: "กรีกโยเกิร์ต · @yogreek._yogurt",
    short_name: "กรีกโยเกิร์ต",
    description: "สั่งกรีกโยเกิร์ตโฮมเมด ทำสดใหม่ตามรอบจัดส่ง",
    start_url: `${base}/`,
    display: "standalone",
    background_color: "#fbf6ee",
    theme_color: "#fbf6ee",
    icons: [
      {
        src: `${base}/images/icon-192.png`,
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: `${base}/images/icon-512.png`,
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
