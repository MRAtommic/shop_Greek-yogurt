# กรีกโยเกิร์ต POS (yogreek._yogurt)

เว็บหน้าร้าน POS สำหรับสั่งกรีกโยเกิร์ตโฮมเมด (`@yogreek._yogurt`) พร้อมแผนที่ปักหมุดจัดส่ง, PromptPay QR ล็อกยอดเงิน, และระบบหลังบ้านจัดลำดับคิวตามรอบจัดส่ง

## 1) การรันบนเครื่อง (Local Full-Stack + SQLite)
- ต้องใช้ **Node.js 22.5 ขึ้นไป**
  ```bash
  npm install
  npm run build
  npm start
  ```
  เปิดที่ `http://localhost:3000` (หลังบ้าน `/admin` PIN เริ่มต้น `1234`)

## 2) การ Deploy ขึ้น GitHub Pages
โปรเจกต์นี้รองรับ **Static Export ขึ้น GitHub Pages** อัตโนมัติผ่าน `.github/workflows/deploy.yml`
1. ใน GitHub Repo → **Settings → Pages** เปลี่ยน **Source** เป็น **`GitHub Actions`**
2. เว็บจะ Build และเปิดใช้งานได้ที่ `https://mratommic.github.io/shop_Greek-yogurt/`
3. **โหมดเก็บข้อมูลบน GitHub Pages:**
   - **แบบพร้อมใช้ทันที (LocalStorage):** เปิดเว็บใช้งาน สั่งของ ดู PromptPay QR ปักหมุด และทดสอบหลังบ้านได้ทันทีในเบราว์เซอร์
   - **แบบรับออเดอร์ข้ามเครื่องจริง (แนะนำสำหรับเปิดขาย):** สร้างโปรเจกต์ฟรีที่ [Supabase](https://supabase.com) → รันไฟล์ `supabase/schema.sql` ใน SQL Editor → นำ `Project URL` และ `anon public key` ไปใส่ใน GitHub Repo **Settings → Secrets and variables → Actions → Variables** ชื่อ:
     - `NEXT_PUBLIC_SUPABASE_URL`
     - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
     แล้วกด Re-run workflow (หรือ push ใหม่) 1 ครั้ง — ออเดอร์จากมือถือลูกค้าจะเด้งเข้า `/admin` แบบออนไลน์ทันที!
