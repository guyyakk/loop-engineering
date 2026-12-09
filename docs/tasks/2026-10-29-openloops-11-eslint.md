# Task: ตั้ง ESLint ให้ OpenLoops

Status: เสร็จ

## Outcome

ทุก push/PR ตรวจโค้ด OpenLoops ด้วย ESLint จริง แทนที่จะเป็น `Lint | Not run | ยังไม่ได้ตั้ง ESLint` ซ้ำทุก spec (ค้างมา 10 spec — ข้อเสนอใน [RETRO](../RETRO.md) ที่ผู้ใช้ตัดสินใจให้ทำเมื่อ 2026-10-29)

## Context and scope

- In scope:
  - ESLint (flat config) ใน `apps/openloops`: กติกาแนะนำของ JavaScript, typescript-eslint, react-hooks, react-refresh
  - script `npm run lint` ที่ไม่ยอมให้มีทั้ง error และ warning (`--max-warnings 0`) — warning ที่ไม่ทำให้ CI ล้มจะถูกปล่อยค้างแบบเดียวกับ `Not run`
  - แก้โค้ดเท่าที่จำเป็นให้ผ่าน โดยพฤติกรรมไม่เปลี่ยน
  - ขั้น Lint ใน job `verify` ของ CI
- Out of scope: lint แบบใช้ข้อมูล type (`strictTypeChecked`), Prettier/จัดรูปแบบโค้ด, Rust (`src-tauri`)
- Constraints:
  - ถ้าต้องปิดกฎหรือข้ามบรรทัด ต้องเขียนเหตุผลไว้ข้างกฎ/บรรทัดนั้น และระบุใน spec
  - ห้ามเปลี่ยนพฤติกรรมแอปเพื่อให้ lint ผ่าน — ถ้าการแก้ที่ lint แนะนำจะเปลี่ยนพฤติกรรม ให้ข้ามพร้อมเหตุผลแทน

## Acceptance criteria

- [x] AC1 `npm run lint` ใน `apps/openloops` ผ่าน ไม่มีทั้ง error และ warning
- [x] AC2 typecheck, test และ build ยังผ่านหลังแก้โค้ด (พฤติกรรมไม่เปลี่ยน)
- [x] AC3 job `verify` ใน `.github/workflows/verify.yml` มีขั้น Lint และ CI บน GitHub ผ่าน
- [x] AC4 lint จับปัญหาได้จริง: ใส่การใช้ hook ผิดกติกาในสำเนาแล้ว `npm run lint` ไม่ผ่าน
- [x] AC5 ทุกกฎที่ปิดหรือบรรทัดที่ข้ามมีเหตุผลกำกับ และอยู่ในรายการของ spec นี้

## สิ่งที่ lint เจอและวิธีจัดการ

ครั้งแรกเจอ 11 ข้อใน 6 จาก 62 ไฟล์ (ESLint 10.13, typescript-eslint 8.72, eslint-plugin-react-hooks 7.1 ซึ่ง `recommended` รวมกฎของ React Compiler, eslint-plugin-react-refresh 0.5)

| กฎ | ที่ | วิธีจัดการ |
| --- | --- | --- |
| `react-refresh/only-export-components` ×4 | `syncedText`, `rolloverLabel`, `meetingLabel`, `MEETINGS` ส่งออกจากไฟล์ component | ย้ายไป `src/components/labels.ts` และ `options.ts` (`WORK_HOURS`, `BUFFERS` ย้ายตามเพราะใช้ตัวช่วยเดียวกัน) — โค้ดเหมือนเดิมทุกบรรทัด |
| `react-hooks/refs` ×2 | `App.tsx`, `useCalendar.ts` แก้ `latest.current` ระหว่าง render | ย้ายไป `useLayoutEffect` — ที่อ่านค่านี้ทั้งหมดอยู่หลัง commit (ตัวจับเวลา, event, effect, หลัง await) จึงได้ค่าเดียวกัน |
| `react-hooks/exhaustive-deps` + `react-hooks/set-state-in-effect` | effect ซิงก์ใหม่เมื่อเวลางานเปลี่ยนใน `useCalendar.ts` | อ่าน `calendarEnabled` จาก ref เพราะตั้งใจให้ effect นี้ทำงานเฉพาะตอนเวลางานเปลี่ยน (การเปิด/ปิดปฏิทินมี effect อื่นดูแล) — ทั้งสองกฎหายไป |
| `@typescript-eslint/no-unused-vars` | `db.ts` ตัด field ด้วย `const { key: _key, ...stored }` | ตั้ง `ignoreRestSiblings` ใน config (เหตุผลอยู่ข้างกฎ) |
| `react-hooks/purity` ×2 | `CalendarSettings.tsx`, `TodayPanel.tsx` เรียก `Date.now()` ตอน render เพื่อบอกว่าข้อมูลปฏิทินเก่าเกิน 1 วัน | **ข้าม** พร้อมเหตุผลบนบรรทัด: ต้องเทียบกับเวลาปัจจุบันทุกครั้งที่ render และแอปไม่ได้ใช้ React Compiler จึงไม่มีการ cache — ทางแก้อื่นคือเพิ่มตัวจับเวลา ซึ่งเปลี่ยนพฤติกรรม |

ไฟล์ที่ไม่ตรวจ (`globalIgnores`): `dist`, `dist-desktop`, `dev-dist` (ของที่ build ขึ้นมา) และ `src-tauri` (Rust)

## Validation plan

| Criterion | Evidence / command | Status | Notes |
| --- | --- | --- | --- |
| AC1 | `npm run lint` | Pass | 0 error 0 warning; รวม `scripts/*.mjs` (globals ของ Node) และ `public/sw-notify.js` (globals ของ service worker) |
| AC2 | `npm run typecheck && npm test && npm run build` + browser pane บน `vite preview` | Pass | ก่อนแก้: typecheck ผ่าน 18 files/154 tests ผ่าน; หลังแก้: ผลเท่าเดิมและ build ผ่าน; browser pane โหมดละเอียด: แผงวันนี้มีป้าย "ประชุมหรือธุระวันนี้" และชิป 7 ตัวของ `MEETINGS`, ส่วนตั้งค่ามีชิป `WORK_HOURS`/`BUFFERS` และส่วน Google Calendar, บอร์ดสัปดาห์กดหัววันแล้วขึ้นป้าย `meetingLabel` พร้อมชิป, สลับกลับโหมดง่ายได้ |
| AC3 | diff ของ `verify.yml` + GitHub Actions run 48068539780 (push `25d8192` พร้อม `1cc2932` เมื่อ 2026-12-08) อ่านผลด้วย `gh run view` | Pass | ขั้น Lint อยู่ระหว่าง Typecheck กับ Test ใน job `verify`; GitHub รันที่ `1cc2932` ซึ่งมี `25d8192` อยู่ และ `apps/` กับขั้นของ job `verify` ไม่เปลี่ยนหลัง `25d8192` — job `verify` (Install, Typecheck, Lint, Test, Build) และ job `docs` ผ่านทุกขั้น |
| AC4 | ไฟล์ probe ชั่วคราวที่มี `useState` ใน `if` และ `useEffect` ขาด dependency แล้ว `npm run lint` | Pass | 1 error (`rules-of-hooks`) + 1 warning (`exhaustive-deps`), exit 1 — warning ก็ทำให้ไม่ผ่านตามตั้งใจ; ลบ probe แล้ว lint ผ่าน |
| AC5 | `grep -rn eslint-disable` + อ่าน `eslint.config.js` | Pass | ข้าม 2 บรรทัด (`purity`) และตั้งค่า 1 กฎ (`ignoreRestSiblings`) ตรงกับตารางข้างบน ทุกจุดมีเหตุผลกำกับ |

## Loop log

| Round | Change / finding | Validation result | Next decision |
| --- | --- | --- | --- |
| 0 | ผู้ใช้สั่งให้ทำต่อหลังถามว่าจะทำข้อเสนอ ESLint และชุดข้อมูลทดสอบหรือไม่ (2026-10-29); `node_modules` ไม่อยู่ในเครื่อง ต้อง `npm ci` ก่อน | — | Implement |
| 1 | `npm ci` แล้วตรวจ baseline; ติดตั้ง ESLint, `eslint.config.js`, script `lint`; แก้ 9 ข้อและข้าม 2 ข้อตามตาราง | typecheck ผ่าน; lint เหลือ 1 warning: directive ข้าม `set-state-in-effect` ที่ใส่ไว้ไม่ถูกใช้ เพราะกฎหายเองหลังอ่าน `calendarEnabled` จาก ref | ลบ directive |
| 2 | ลบ directive ที่ไม่ใช้, เพิ่มขั้น Lint ใน CI | lint 0/0, typecheck, 154 tests, build ผ่าน; probe จับได้; browser pane ผ่าน | รอ push เพื่อตรวจ CI (AC3) |

## Remaining risk

- browser pane ลงทะเบียน service worker ไม่ได้เลยในรอบนี้ (ทดสอบด้วย `sw-notify.js` ที่ไม่ได้แก้ใน scope แยกก็ไม่ได้ ทั้งที่ `fetch('/sw.js')` ได้ 200) — เป็นข้อจำกัดของสภาพแวดล้อม ไม่เกี่ยวกับงานนี้ แต่แปลว่ารอบนี้ไม่ได้ตรวจการทำงาน offline ของ PWA
- ถ้าวันหน้าใช้ React Compiler ต้องทบทวน 2 บรรทัดที่ข้าม `purity` เพราะ compiler อาจ cache ค่าที่เรียก `Date.now()`
- `npm ci` เตือนว่า `glob@11.1.0` (dependency ทางอ้อมที่มีอยู่เดิม) เลิกสนับสนุนแล้ว — นอกขอบเขตงานนี้

## ตรวจโดยคน

None

## Human decision needed

None
