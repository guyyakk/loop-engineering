# QMS — ระบบบริหารคุณภาพ

เริ่มจากวงจร NCR (พบของเสีย → ตัดสินว่าจะทำอะไรกับของเสีย → ตรวจยืนยันแล้วปิด) เพื่อทดลองว่าใช้ในโรงงานได้จริงหรือไม่ — PWA เก็บข้อมูลใน IndexedDB ของเครื่อง ยังไม่มี server

แนวคิด ตัวชี้วัดการทดลอง และแผนทั้งหมดอยู่ที่ [docs/tasks/2026-12-03-qms-0-epic.md](../../docs/tasks/2026-12-03-qms-0-epic.md) · กติกาของ NCR อยู่ที่ [spec 1](../../docs/tasks/2026-12-03-qms-1-ncr.md)

## รัน

```bash
npm install
npm run dev        # พัฒนา (http://localhost:5174)
npm run build && npm run preview   # ลองแบบ PWA จริง (http://localhost:4174)
npm run build:pages && npm run preview:pages   # แบบเดียวกับบน GitHub Pages (http://localhost:4175/loop-engineering/qms/)
```

ใช้พอร์ตคนละชุดกับ OpenLoops (5173/4173) จึงเปิดพร้อมกันได้

**โหมดตัวอย่าง:** เปิด http://localhost:5174/?demo จะได้ NCR ตัวอย่างย้อนหลังประมาณ 1 ปี (ราว 120 ใบ) ครบทุกสถานะ มีใบเกินกำหนดด้วย และมีข้อมูลพอให้หน้า "ภาพรวม" แสดงแนวโน้ม อยู่ในฐานข้อมูลแยก (`qms-demo`) กดอะไรก็ได้ไม่กระทบข้อมูลจริง อยากเริ่มใหม่ให้กด "เริ่มข้อมูลตัวอย่างใหม่" ที่หน้า "ข้อมูล"

## ข้อมูลอยู่ที่ไหน

- อยู่ใน browser ของเครื่องนั้นเท่านั้น หลายเครื่องยังใช้ข้อมูลชุดเดียวกันไม่ได้ (รอ spec 4 ซึ่งต้องเลือก server ก่อน)
- หน้า "ข้อมูล" (`#data`):
  - **ดาวน์โหลด CSV** — เปิดใน Excel แล้วภาษาไทยถูกต้อง
  - **ดาวน์โหลดไฟล์สำรอง** — JSON รวมรูป แอปจะเตือนเมื่อไม่ได้สำรองเกิน 7 วัน
  - **นำเข้าไฟล์สำรอง** — ตรวจทั้งไฟล์และถามก่อนแทนที่ ถ้าไฟล์เสีย ข้อมูลเดิมจะไม่ถูกแตะ
- ลบ NCR ไม่ได้ (ISO 9001 ข้อ 7.5.3) ให้ "ยกเลิก" พร้อมเหตุผลแทน และทุกการเปลี่ยนแปลงมีประวัติว่าใคร เมื่อไร ทำอะไร
- ถ้าล้างข้อมูลเว็บไซต์ของ browser ข้อมูลจะหายทั้งหมด จึงควรเก็บไฟล์สำรองไว้นอกเครื่องเสมอ

## ทดลองจริงบน iPad: GitHub Pages

แอปขึ้นที่ `https://guyyakk.github.io/loop-engineering/qms/` เมื่อกด Run workflow ของ "Deploy QMS" (`.github/workflows/pages.yml`) จาก main เท่านั้น — workflow ติดตั้งด้วย `npm ci` แล้ว typecheck, lint, test และ `npm run build:pages` ก่อน deploy

- `npm run build:pages` = build เดียวกับ `npm run build` แต่ทุกไฟล์, `start_url` และ scope ของ service worker อยู่ใต้ `/loop-engineering/qms/` (`mode` = `pages` ใน `vite.config.ts`)
- รุ่นของแอปในหน้า "ข้อมูล" = commit 7 ตัวแรก (workflow ใส่ให้ทาง `VITE_COMMIT`) และวันเวลา build ตามเวลาไทย; `npm run dev` แสดง "dev"
- ขั้นตอนเปิด Pages, ติดตั้งบน iPad, สำรองข้อมูล, อัปเดต และตัวเลขที่ต้องเก็บ อยู่ใน [คู่มือทดลอง](../../docs/qms-pilot.md)

## ลองบน iPad ผ่านคอม (ต่อ Wi-Fi วงเดียวกับคอม)

```bash
npm run dev -- --host
```

1. Vite จะแสดงบรรทัด `Network: http://192.168.x.x:5174/` ให้ใช้ที่อยู่นั้น ถ้า Windows Firewall ถาม ให้อนุญาต Node.js บน Private network
2. บน iPad เปิด Safari ไปที่ที่อยู่นั้นต่อท้ายด้วย `?demo` เช่น `http://192.168.1.20:5174/?demo`
3. กดแชร์ → "เพิ่มไปยังหน้าจอโฮม" เพื่อเปิดแบบเต็มจอ

ข้อจำกัด:

- เปิดผ่าน http ในวง LAN จะใช้ตอนไม่มีเน็ตไม่ได้ เพราะ service worker ต้องใช้ https
- ข้อมูลที่บันทึกบน iPad อยู่ใน Safari ของ iPad ไม่ใช่ในคอม
- ข้อมูลผูกกับที่อยู่ ถ้า IP ของคอมเปลี่ยน iPad จะเห็นแอปว่าง — การทดลองจริงหลายสัปดาห์จึงใช้ GitHub Pages ด้านบน
- กล้อง, Apple Pencil (Scribble) และการเพิ่มไปหน้าจอโฮมยังรอทดสอบบน iPad จริง ดูขั้นตอนใน [docs/HUMAN_CHECKS.md](../../docs/HUMAN_CHECKS.md)

## ตรวจ

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

CI ใช้ชุดคำสั่งเดียวกันนี้ (job `qms` ใน `.github/workflows/verify.yml`)

## โครงสร้าง

- `src/domain/ncr.ts` — กติกาของ NCR ทั้งหมด เป็นฟังก์ชันล้วนและมี test
  - สถานะและการเปลี่ยนสถานะ
  - ตัดสิน, ปิด, ยกเลิก, เปิดกลับ และแก้ไข พร้อมบันทึกประวัติ
  - เลขที่ `NCR-ปปปป-NNNN`
  - อายุของใบ และเกณฑ์เกินกำหนด
  - แท็บรายการ และการค้นหา
- `src/domain/lists.ts` — ประเภทของเสียเริ่มต้น หน่วย และชื่อคนที่เคยใช้
- `src/domain/csv.ts` — CSV สำหรับ Excel (UTF-8 BOM และกันข้อความถูกตีความเป็นสูตร)
- `src/domain/backup.ts` — รูปแบบไฟล์สำรอง การตรวจไฟล์ก่อนนำเข้า และการเตือนให้สำรอง
- `src/domain/demo.ts` — ข้อมูลตัวอย่างของ `?demo`
- `src/db.ts` — Dexie/IndexedDB (ตาราง ncrs, photos, settings) ออกเลข NCR ใน transaction เดียวกับการบันทึก จึงไม่ได้เลขซ้ำ และขอให้ browser เก็บข้อมูลถาวร
- `src/version.ts` — รุ่นของแอปที่หน้า "ข้อมูล" แสดง
- `src/routes.ts` — หน้าต่าง ๆ และ hash:
  - `#`, `#dispositioned`, `#closed`, `#all` — แท็บรายการ
  - `#new` — บันทึก NCR ใหม่
  - `#ncr/<เลขที่>` และ `#ncr/<เลขที่>/edit` — ดูและแก้ไข NCR
  - `#data` — หน้าข้อมูล
- `src/components/`
  - ฟอร์ม NCR: ซ้ายเป็นบริบท กลางเป็นตัวปัญหา
  - รายการตามสถานะ
  - หน้ารายละเอียด: ฟอร์มตัดสิน, ปิด, ยกเลิก และเปิดกลับ พร้อมประวัติ
  - หน้าข้อมูล
  - รูปถ่าย
- `src/photo.ts` — ย่อรูปก่อนเก็บ (ด้านยาวสุด 1600px)
- `scripts/make-icons.mjs` — สร้างไอคอน PNG ของ PWA (`npm run icons`)
