# Task: เห็นงานค้างของทุก worktree ก่อนเริ่มงานใหม่

Status: เสร็จ

## Outcome

ก่อนเริ่มงานใหม่ ผู้ทำงาน (AI หรือคน) รันคำสั่งเดียว `node scripts/wip.mjs` แล้วรู้ว่างานเดียวกันมีคนทำอยู่แล้วใน worktree อื่นหรือไม่ และมีงานที่เสร็จแล้วแต่ยังไม่ commit ค้างอยู่ที่ไหนบ้าง

## ที่มา

สำรวจทุก worktree เมื่อ 2026-12-22 (อ่านอย่างเดียว):

- ข้อเสนอ "ชุดข้อมูลตัวอย่าง" ใน [RETRO](../RETRO.md) ถูกทำซ้ำสองครั้งเป็น openloops-12 ทั้งคู่: ในโฟลเดอร์หลัก (2026-10-29, `/#demo`, ทำค้างไว้) และใน worktree `determined-payne-c769d3` (2026-11-04, `/?seed=demo`, เสร็จและใช้ต่อใน openloops-13) — session หลังมองไม่เห็นงานแรกเพราะยังไม่ commit
- openloops-12 และ 13 ใน worktree นั้นปิด spec แล้วตั้งแต่ 2026-11-04 แต่ยังไม่ commit และ nutrition API ในโฟลเดอร์หลักยังไม่ commit ตั้งแต่ 2026-08-30
- `check-docs` กับ `ci-local` ตรวจเฉพาะไฟล์ในโฟลเดอร์ที่รัน และ CI เห็นเฉพาะสิ่งที่ push แล้ว จึงไม่มีอะไรมองเห็นงานเหล่านี้

## Context and scope

- In scope:
  - `scripts/wip.mjs` (Node กับ git เท่านั้น ไม่ติดตั้ง package) และ `scripts/wip.test.mjs`
  - ขั้น test ใน job `docs` ของ `verify.yml`
  - กติกา: รันก่อนเปิด spec ใหม่ และรายงานตอนจบว่างาน commit แล้วหรือยัง (`AGENTS.md`, `docs/LOOP_WORKFLOW.md`, `templates/BUILD_PROMPT.md`, `docs/tasks/README.md`, `README.md`)
- Out of scope:
  - commit, push, merge, ลบ หรือย้ายงานค้างใด ๆ — เป็นการตัดสินใจของผู้ใช้ (ดู Human decision needed)
  - เห็นงานที่อยู่ในเครื่องอื่น หรือ branch บน GitHub ที่ไม่มี worktree ในเครื่องนี้
- Constraints:
  - อ่านอย่างเดียวจริง: worktree อื่นอาจมี session ทำงานอยู่ จึงต้องไม่แย่ง lock ของ git (`--no-optional-locks`) และไม่เขียนไฟล์ใด ๆ
  - ใช้ตัวอ่าน `Status:` เดียวกับ `check-docs.mjs` ไม่เขียนซ้ำ

## Acceptance criteria

- [x] AC1 `node scripts/wip.mjs` แสดงทุก worktree: branch, จำนวนไฟล์ที่ยังไม่ commit พร้อมช่วงวันที่แก้, commit ที่อยู่แค่ในเครื่องนี้ และ spec ที่ยังไม่อยู่ใน main พร้อม `Status:` โดยไม่แก้อะไรใน worktree ใดเลย
- [x] AC2 สรุป "ต้องดู" ท้ายผล และ exit 1 เมื่อเจอ: spec เรื่องเดียวกันหรือเลขชนกันคนละไฟล์, spec ที่ปิดแล้วแต่ยังไม่ commit, ไฟล์ที่ไม่ได้ commit เกิน 7 วัน, commit ที่ไม่ได้ push เกิน 7 วัน; exit 0 เมื่อไม่มี และ 2 เมื่อรันไม่ได้
- [x] AC3 test บน git repo จำลองที่มี worktree จริง มีทั้งเคสที่ต้องเจอและเคสที่ต้องเงียบของทุกข้อใน AC2
- [x] AC4 รันกับเครื่องนี้แล้วเจองานซ้ำของ openloops-12 และงานค้างตามหัวข้อ "ที่มา"
- [x] AC5 กติกาบอกให้รันก่อนเปิด spec ใหม่ หยุดถามผู้ใช้เมื่อเจองานซ้ำ และบอกสถานะ commit ตอนจบงาน; RETRO มีแถวของเหตุการณ์นี้

## Validation plan

| Criterion | Evidence / command | Status | Notes |
| --- | --- | --- | --- |
| AC1 | รันกับเครื่องนี้ เทียบกับการสำรวจด้วยมือ + เทียบ `git status` และเวลาแก้ index ของทุก worktree ก่อน/หลัง | Pass | 9 worktree ใน 1.6 วินาที; จำนวนไฟล์ตรงกับที่นับด้วยมือ (28, 8 และ 78 ไฟล์ ไม่รวม `.claude/`); index และ status ของทุก worktree เหมือนเดิม และ test ยืนยันว่า `git status` ปกติจะเขียน index ในสภาพเดียวกัน |
| AC2 | `node --test scripts/wip.test.mjs` | Pass | 17 ผ่าน 0 ไม่ผ่าน รวม exit 0, 1 และ 2 |
| AC3 | `node --test scripts/wip.test.mjs` + เอากติกาออกทีละข้อแล้ว test ต้องไม่ผ่าน | Pass | เอาออก 18 จุดในสำเนา test ไม่ผ่านทั้ง 18 จุด |
| AC4 | `node scripts/wip.mjs` | Pass | exit 1 ต้องดู 5 ข้อ: openloops-12-demo-data ซ้ำ 2 ไฟล์, โฟลเดอร์หลัก 13 ไฟล์ (114 วัน), `project-reminder-work-planner` 23 ไฟล์ (47 วัน), `medicine-validation-cycle` 8 ไฟล์ (19 วัน), `mobile-game-ragnarok-style` 77 ไฟล์ (13 วัน) |
| AC5 | อ่าน diff + `node scripts/check-docs.mjs` | Pass | แก้ 5 ไฟล์กติกา และเพิ่มแถว RETRO 2026-12-22 |
| CI ในเครื่อง | `node scripts/ci-local.mjs` แยกรันทีละ job ขนานกัน บน clone ของ main ที่วางเฉพาะไฟล์ของงานนี้ทับ | Pass | ผ่านทั้ง 4 job (verify, qms, canslim, docs); ใช้ clone เพราะโฟลเดอร์หลักมีไฟล์ค้างของงานอื่นปนอยู่; job docs รันซ้ำกับไฟล์ชุดสุดท้ายหลังเติมตารางนี้ |

## Loop log

| Round | Change / finding | Validation result | Next decision |
| --- | --- | --- | --- |
| 0 | ผู้ใช้สั่ง "improve"; สำรวจทุก worktree แล้วพบงานซ้ำและงานเสร็จที่ไม่ได้ commit (หัวข้อ "ที่มา") | — | Implement |
| 1 | `scripts/wip.mjs` + test, export ตัวอ่าน spec จาก `check-docs.mjs`, ขั้น test ใน CI, กติกาและแถว RETRO | ผ่านทุกเกณฑ์; ทบทวนแล้วเพิ่มชื่อโฟลเดอร์ในข้อความตอน git ไม่ผ่าน | จบงาน |
| 2 | ใช้จริงแล้วเตือนเกิน: session QMS กำลังรวม main เข้า branch จึงถูกนับ spec ที่มากับ main เป็นงานค้าง ทั้งที่เหมือนใน main ทุกตัวอักษร → นับเฉพาะ spec ที่ต่างจาก main (2026-12-22) | test ใหม่ไม่ผ่านก่อนแก้ และผ่านหลังแก้; 17 tests ผ่าน | จบงาน |

## Remaining risk

- อายุงานดูจากเวลาแก้ไฟล์ ถ้าคัดลอกหรือกู้ไฟล์มาใหม่ อายุจะเริ่มนับใหม่
- งานซ้ำจับจากชื่อ spec เท่านั้น: เรื่องเดียวกันที่ตั้งชื่อคนละแบบและไม่มีเลข จะไม่ถูกเตือน แต่ยังเห็นในรายการ spec ของแต่ละ worktree
- CI รันได้แค่ test ของตัวตรวจ ไม่เห็นงานค้างในเครื่อง — ได้ผลเมื่อมีคนหรือ AI รันตามกติกาเท่านั้น

## ตรวจโดยคน

None

## Human decision needed

งานค้างที่พบ:

1. ทำแล้ว 2026-12-22: ผู้ใช้ให้ทิ้ง openloops-12 ฉบับในโฟลเดอร์หลัก (`src/dev/`, effect ใน `App.tsx` และไฟล์ spec) เพราะฉบับใน worktree `determined-payne-c769d3` เสร็จและ openloops-13 ใช้อยู่
2. ทำแล้ว 2026-12-22: ผู้ใช้ให้ commit openloops-12 และ 13 ใน worktree นั้น (`3797065`) แล้วรวมเข้า main
3. method-validation-planner commit แล้วบน branch ของมัน (`9762441`) ยังไม่รวม; pocket-saga มี session ทำงานอยู่ ให้ commit ใน session นั้น
4. ยังเปิดอยู่: nutrition API ในโฟลเดอร์หลัก — ย้ายไป `apps/nutrition-api/`, แยก repo หรือทิ้ง
