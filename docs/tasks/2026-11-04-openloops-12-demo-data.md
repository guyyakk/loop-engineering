# Task: OpenLoops 12 — ชุดข้อมูลตัวอย่างโหลดซ้ำได้ด้วยคำสั่งเดียว

Status: เสร็จ

> spec ย่อยที่ 12 ของ [2026-09-24-openloops-0-epic.md](2026-09-24-openloops-0-epic.md) — มาจากข้อเสนอในแถว spec 5 ของ [RETRO.md](../RETRO.md) ที่ผู้ใช้ตัดสินใจให้ทำต่อจาก [ESLint](2026-10-29-openloops-11-eslint.md)

## Outcome

นักพัฒนาเปิด `http://localhost:5173/?seed=demo` ตอนรัน `npm run dev` แล้วได้ข้อมูลตัวอย่างชุดเดิมทุกครั้ง อิงกับวันที่จริงของเครื่อง จึงไม่ต้องสร้างข้อมูลทดสอบด้วยมือใน IndexedDB อีก

## Context and scope

- In scope: `src/devSeed.ts`, การเรียกจาก `main.tsx` เฉพาะตอน dev, คำอธิบายใน README ของแอป
- Out of scope: ข้อมูลตัวอย่างใน build จริง, ปุ่มโหลดตัวอย่างในหน้าจอ
- Constraints: ต้องไม่ติดไปกับ build ที่ส่งให้ผู้ใช้; แทนที่ข้อมูลเฉพาะ origin ของ dev server ซึ่งแยกจากแอปจริงอยู่แล้ว

## Acceptance criteria

- [x] AC1 เปิด `/?seed=demo` บน dev server แล้วข้อมูลถูกแทนที่ด้วยชุดตัวอย่าง (งานวันนี้ทั้งค้างและเสร็จ, งานค้างจากวันก่อน, ประวัติวันก่อน, งานวันหน้า, ไว้ก่อน, งานมีขั้นตอน, งานรอคนอื่น) และ `?seed=demo` หายจาก URL เพื่อไม่ให้ทับซ้ำตอนรีโหลด
- [x] AC2 ชุดตัวอย่างผ่านการตรวจของไฟล์สำรอง (`parseBackup`) และอิงวันที่ที่ส่งเข้าไป จึงทดสอบซ้ำได้
- [x] AC3 `npm run build` ไม่มีโค้ดหรือข้อความของชุดตัวอย่างติดไป
- [x] AC4 typecheck, lint, test, build และ `node scripts/check-docs.mjs` ผ่าน

## Validation plan

| Criterion | Evidence / command | Status | Notes |
| --- | --- | --- | --- |
| AC1 | เปิดใน browser pane ที่ dev server | Pass | `?seed=demo` หายจาก URL; เห็นครบในหน้าวันนี้, จันทร์, ศุกร์, 14 พ.ย. และไว้ก่อน; เปิดซ้ำได้ชุดเดิม |
| AC2 | `src/devSeed.test.ts` | Pass | 3 tests รวมส่งผ่าน `parseBackup` และเปลี่ยนวันที่ |
| AC3 | ค้นข้อความตัวอย่างใน `dist/` | Pass | ไม่พบทั้งข้อความตัวอย่างและชื่อฟังก์ชัน เพราะ `main.tsx` เรียกเฉพาะใน `import.meta.env.DEV` |
| AC4 | `npm run typecheck && npm run lint && npm test && npm run build` + `node scripts/check-docs.mjs` | Pass | 194 tests |

## Loop log

| Round | Change / finding | Validation result | Next decision |
| --- | --- | --- | --- |
| 0 | ทำตามข้อเสนอใน RETRO ก่อนย้ายหน้าจอ เพราะ [spec 13](2026-11-04-openloops-13-day-page.md) ต้องใช้ข้อมูลทดสอบ (2026-11-04) | — | Implement |
| 1 | `src/devSeed.ts`, เรียกจาก `main.tsx` เฉพาะตอน dev, README | ผ่านทุกเกณฑ์ และใช้ตรวจ spec 13 จริงใน browser pane | จบ |

## ตรวจโดยคน

None

## Human decision needed

None
