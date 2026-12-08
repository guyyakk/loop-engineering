# Task: รันทุก job ของ CI ในเครื่องเป็นหลักฐานก่อน push

Status: เสร็จ

## Outcome

ก่อน push ผู้ทำงาน (AI หรือคน) รันคำสั่งเดียว `node scripts/ci-local.mjs` แล้วได้ผลผ่าน/ไม่ผ่านต่อ job ของ `.github/workflows/verify.yml` จากสำเนาไฟล์ที่ git จะ commit — spec ปิดได้ด้วยหลักฐานจริงแทนแถว `CI บน GitHub | Not run` ที่ค้างซ้ำมา 4 spec และการดูผลบน GitHub หลัง push เป็นขั้นตอนที่ชัดเจนใน `docs/HUMAN_CHECKS.md`

## ที่มา

แถว "CI บน GitHub — Not run เพราะต้อง push ก่อน" เกิดซ้ำใน:

- [openloops-1](2026-09-24-openloops-1-capture-and-loops.md)
- [docs-checker-ci](2026-10-29-docs-checker-ci.md) — RETRO ตัดสินว่า "ไม่ปรับ" และใช้วิธีรันคำสั่งเดียวกับ CI บนสำเนาที่ export จาก git ด้วยมือแทน
- [openloops-11-eslint](2026-10-29-openloops-11-eslint.md) — AC3 ค้าง ทำให้ Status ยัง `กำลังทำ`
- qms-1-ncr ใน branch `claude/qms-development-ede90e` (ยังไม่ commit) ซึ่งเสนอ spec นี้ในแถว RETRO 2026-12-04 ของ branch นั้น

ครบเงื่อนไข "`Not run` ด้วยเหตุผลเดิมซ้ำครบ 3 spec" ของ `AGENTS.md` ข้อ 6 — วิธีชั่วคราว (copy ไฟล์ไปโฟลเดอร์ชั่วคราวแล้วรัน npm ci, typecheck, lint, test ด้วย TZ=UTC, build ทีละคำสั่งเอง) ทำด้วยมือ จึงตกหล่นหรือต่างจาก CI ได้ และไม่มีที่ใน spec บอกว่าทำแล้ว

## Context and scope

- In scope:
  - `scripts/ci-local.mjs` (Node ล้วน ไม่ติดตั้ง package) และ `scripts/ci-local.test.mjs` (`node --test`)
  - ขั้น test ของ ci-local ใน job `docs` ของ `verify.yml`
  - กติกา: `templates/TASK_SPEC.md` (แถว `CI ในเครื่อง`), `docs/LOOP_WORKFLOW.md`, `docs/HUMAN_CHECKS.md` (ขั้นตอนหลัง push) และไฟล์ที่ไล่ขั้นตอนก่อนจบงานหรือ review (`AGENTS.md`, `templates/BUILD_PROMPT.md`, `templates/REVIEW_PROMPT.md`, `docs/tasks/README.md`, `README.md`) ให้พูดตรงกัน
- Out of scope:
  - แก้ spec เก่าที่มีแถว `Not run` รวม spec 11 ที่ยัง `กำลังทำ` (ดู Human decision needed)
  - แถว RETRO ของ qms-1 ซึ่งอยู่ใน branch อื่นที่ยังไม่ commit
  - จำลอง Linux ในเครื่อง (Docker/WSL), รัน job ขนานกัน, cache ของ CI
  - commit, push, เปิด PR, merge
- Constraints:
  - ไม่แตะโค้ดใน `apps/`
  - อ่าน YAML เฉพาะรูปแบบที่ `verify.yml` ใช้จริง รวม `defaults.run.working-directory` ของ job qms ใน branch QMS — รูปแบบหรือ key อื่นต้องหยุดพร้อมเลขบรรทัด ไม่ใช่อ่านผิดแบบเงียบ ๆ
  - ทำงานได้ทั้ง Windows (เรียกจาก PowerShell หรือ Git Bash) และ Linux (CI)

## การออกแบบ

| เรื่อง | เลือก | เหตุผล |
| --- | --- | --- |
| ไฟล์ที่ export | `git ls-files -z --eol -co --exclude-standard` ข้ามไฟล์ที่ลบในเครื่องแล้ว และโฟลเดอร์ (submodule หรือ repo ซ้อน) | เท่ากับสิ่งที่ `git add -A` จะ commit; `--eol` บอกว่า git มองไฟล์เป็น text หรือ binary และ line ending ทั้งในเครื่องและใน index |
| line ending | แปลง CRLF เป็น LF เมื่อ `core.autocrlf` เป็น true/input, ไฟล์ไม่มี attribute, ในเครื่องเป็น `crlf`/`mixed` และใน index ไม่มี CRLF; attribute `-text` คัดลอกตรง ๆ; attribute อื่นหยุดพร้อมบอกไฟล์ | เครื่องนี้ตั้ง `core.autocrlf=true` (ค่าเริ่มต้นของ Git for Windows) — 108 ไฟล์เป็น CRLF ในเครื่องแต่ CI บน Linux เห็น LF ถ้าคัดลอกตรง ๆ จะไม่ใช่ไฟล์ที่ CI เห็น; repo ยังไม่มี `.gitattributes` |
| ตัวอ่าน YAML | เขียนเองเฉพาะ comment (ทั้งบรรทัดและ ` #` ท้ายค่า), mapping และ list แบบ block, ค่า plain บรรทัดเดียว, flow list อย่าง `[main]` — รูปแบบอื่น (quote, `\|`/`>`, anchor, tag, flow mapping, tab, หลายเอกสาร, list ที่ย่อหน้าเท่ากับ key) หยุดพร้อมเลขบรรทัด | ห้ามติดตั้ง package; ตัวอ่านที่รู้จักน้อยแต่ไม่เดาปลอดภัยกว่าตัวอ่านที่อ่านผิดแบบเงียบ ๆ; test อ่าน `verify.yml` จริงทุกครั้งใน CI จึงรู้ทันทีเมื่อไฟล์เริ่มใช้รูปแบบใหม่ |
| key ของ GitHub Actions | workflow: `name`, `on`, `jobs`; job: `name`, `runs-on`, `defaults.run.working-directory`, `steps`; step: `name`, `uses`, `with`, `run`, `working-directory`; action: `actions/checkout` (ไม่มี `with`) และ `actions/setup-node` (`node-version` เป็นเลข major, `cache`, `cache-dependency-path`) — key หรือ action อื่นหยุดก่อนรัน | key อย่าง `if`, `env`, `shell`, `needs`, `strategy` เปลี่ยนผลของ CI ถ้าข้ามไปเงียบ ๆ ผล "ผ่าน" จะไม่ใช่หลักฐาน |
| การรันขั้น `run:` | `bash -e <ไฟล์สคริปต์>` แบบ shell ค่าเริ่มต้นของ GitHub บน Linux; Windows ใช้ bash ของ Git for Windows ที่หาจาก `git --exec-path` ไม่ใช้ `bash` จาก PATH; env เพิ่ม `TZ=UTC` และ `CI=true` | PowerShell ในเครื่องนี้ไม่มี `bash` ใน PATH และ `bash` ใน PATH ของ Windows บางเครื่องคือ WSL ซึ่งรันคนละระบบ; runner ของ GitHub เป็น UTC และตั้ง `CI=true` |
| job | ทีละ job ตามลำดับในไฟล์ แต่ละ job เริ่มจากโฟลเดอร์ว่าง และ `actions/checkout` คัดลอกสำเนาใหม่ทั้งชุด; ขั้นที่ไม่ผ่านทำให้ขั้นต่อไปใน job ไม่รัน | GitHub ให้แต่ละ job checkout ของตัวเอง — ถ้าใช้โฟลเดอร์ร่วม `node_modules`/`dist` ของ job ก่อนจะบังผลของ job หลัง |
| `actions/setup-node` | ใส่โฟลเดอร์ของ Node ที่รันสคริปต์ไว้หน้า PATH และขั้นนี้ไม่ผ่านถ้า major ไม่ตรง `node-version` | ผลจาก Node คนละ major ไม่ใช่หลักฐานแทน CI |
| exit code | 0 ทุก job ผ่าน, 1 มี job ไม่ผ่าน, 2 รันไม่ได้ (ไม่ใช่ git repo, ไม่มี `verify.yml`, รูปแบบไม่รองรับ, ไม่มี job ชื่อนั้น, ไม่พบ bash) | แยก "CI จะไม่ผ่าน" ออกจาก "เครื่องมือตอบไม่ได้" |
| หลัง push | ไม่มีแถว CI บน GitHub ใน spec; ขั้นตอนดูผลอยู่ใน `docs/HUMAN_CHECKS.md` หัวข้อ "หลัง push" | ผลบน GitHub มีหลัง push เท่านั้น ถ้าเป็นแถวใน spec จะค้าง `Not run` ทุก spec; ไม่ใช่เกณฑ์ราย spec จึงไม่ทำเป็น checkbox ที่ต้องซิงก์กับ spec |
| `scripts/check-docs.mjs` | ไม่แก้ | บังคับให้มีแถว `CI ในเครื่อง` ได้แค่โดยเทียบชื่อแถว และต้องมีวันตัดรูปแบบใหม่อีกชุด แต่พิสูจน์ไม่ได้ว่ารันจริง — ให้ผู้ review ตรวจแทน (`templates/REVIEW_PROMPT.md`) |

## Acceptance criteria

- [x] AC1 `node scripts/ci-local.mjs` export ไฟล์จาก `git ls-files -co --exclude-standard` ไปโฟลเดอร์ชั่วคราว: มีไฟล์ untracked ที่ไม่ถูก ignore, ไม่มีไฟล์ที่ถูก ignore หรือลบในเครื่องแล้ว, CRLF กลายเป็น LF แบบที่ git เก็บเมื่อ `core.autocrlf` เป็น true/input และไฟล์ binary ไม่ถูกแตะ
- [x] AC2 รันขั้น `run:` ของทุก job ใน `verify.yml` ตามลำดับด้วย `bash -e`, `TZ=UTC`, `CI=true` ใน `working-directory` ของขั้น หรือ `defaults.run.working-directory` ของ job (ไม่มีทั้งสอง = root ของสำเนา); แต่ละ job ได้สำเนาใหม่; ขั้นที่ไม่ผ่านทำให้ขั้นต่อไปใน job ไม่รัน; `actions/setup-node` ไม่ผ่านถ้า major ของ Node ในเครื่องไม่ตรง
- [x] AC3 สรุปผ่าน/ไม่ผ่านต่อ job (job ที่ไม่ผ่านบอกชื่อขั้นและ exit code), exit 0 เมื่อผ่านทุก job และ 1 เมื่อมี job ไม่ผ่าน; ใส่ชื่อ job เพื่อรันเฉพาะ job นั้นได้
- [x] AC4 รูปแบบ YAML, key หรือ action ที่ยังไม่รองรับ และชื่อ job ที่ไม่มี ทำให้หยุดก่อนรันพร้อมเลขบรรทัดหรือเหตุผล และ exit 2
- [x] AC5 `node --test scripts/ci-local.test.mjs` ครอบคลุม AC1–AC4 รวม job ไม่ผ่าน, `defaults` ของ job แบบ qms และการอ่าน `verify.yml` จริง; job `docs` ใน `verify.yml` รัน test นี้
- [x] AC6 `node scripts/ci-local.mjs` ผ่านบน tree ปัจจุบันทุก job; `node --test scripts/check-docs.test.mjs` และ `node scripts/check-docs.mjs` ผ่าน
- [x] AC7 `templates/TASK_SPEC.md`, `docs/LOOP_WORKFLOW.md`, `docs/HUMAN_CHECKS.md` และไฟล์ที่ไล่ขั้นตอนก่อนจบงาน บอกตรงกันว่าหลักฐานก่อน push คือแถว `CI ในเครื่อง` จาก `node scripts/ci-local.mjs` และการดูผลบน GitHub หลัง push เป็นขั้นตอนใน `docs/HUMAN_CHECKS.md` แทนแถว `CI บน GitHub | Not run`

## Validation plan

| Criterion | Evidence / command | Status | Notes |
| --- | --- | --- | --- |
| AC1 | test export 4 เคสใน `scripts/ci-local.test.mjs` + รันบน repo นี้เทียบกับนับเองจาก `git ls-files -z --eol -co --exclude-standard` + ไฟล์ probe ที่ยังไม่ add | Pass | สคริปต์รายงาน 131 ไฟล์ แปลง 108 ไฟล์ ตรงกับที่นับเอง (108 = `w/crlf` ที่ index ไม่มี CRLF และไม่มี attribute); probe `docs/ci-local-probe.md` ที่มีลิงก์เสียถูก export (132 ไฟล์) และ job docs จับได้ — ลบ probe แล้ว |
| AC2 | test end-to-end 5 job บน git repo จำลอง + รันบน tree ปัจจุบัน | Pass | job ที่ตรวจ `TZ`/`CI`/โฟลเดอร์ตาม defaults และตามขั้นผ่าน; job ถัดไปไม่เห็นไฟล์ที่ job ก่อนสร้าง; ขั้นหลัง `exit 3` ไม่รัน; `node-version: 1` ไม่ผ่าน; รันจริง vitest ทำงานใน `…/Temp/ci-local-*/job-1/apps/openloops` |
| AC3 | test end-to-end + รันจริง 3 แบบ | Pass | ทุก job: exit 0 `ผ่านทุก job (2 job)`; `docs` อย่างเดียวจาก PowerShell: exit 0; probe: exit 1 `ไม่ผ่าน: docs — ขั้น "Check docs" exit 1` |
| AC4 | test รูปแบบ YAML 10 แบบ, key/action 11 แบบ + end-to-end exit 2 | Pass | ทุกแบบหยุดพร้อมเลขบรรทัดที่ถูก; ชื่อ job ที่ไม่มีบอกรายชื่อ job ที่มี; exit 2 โดยไม่มี job ใดเริ่ม |
| AC5 | `node --test scripts/ci-local.test.mjs` + mutation 12 แบบในสำเนา + อ่าน `verify.yml` ของ branch QMS + diff ของ `verify.yml` | Pass | 12/12 ผ่าน (~2.5 วินาที); ผ่านตั้งแต่ครั้งแรกจึงลองใส่บั๊ก 12 แบบในสำเนา (ปิดการแปลง CRLF, ใช้โฟลเดอร์ร่วม, ไม่ตั้ง TZ/CI, ไม่หยุดเมื่อขั้นไม่ผ่าน, ไม่ใช้ defaults ของ job, exit 0 เสมอ, export ไฟล์ที่ ignore, ไม่เทียบ Node, เลขบรรทัดเพี้ยน, ยอมทุก key, ไม่ดู CRLF ใน index, export ไฟล์ที่ลบแล้ว) — test จับได้ทุกแบบ; job qms ของ branch QMS อ่านได้และทุกขั้นอยู่ใน `apps/qms`; job docs มีขั้น "Test CI local runner" |
| AC6 | แถว `CI ในเครื่อง` + `node --test scripts/check-docs.test.mjs` + `node scripts/check-docs.mjs` | Pass | 30/30; ตัวตรวจเอกสารผ่านบนไฟล์ชุดสุดท้าย (ดู Loop log รอบ 1) |
| AC7 | `git diff` + นับ `ci-local` / `CI ในเครื่อง` / `หลัง push` ใน 9 ไฟล์กติกา + grep `CI บน GitHub` นอก spec และ RETRO | Pass | ทุกไฟล์อ้าง `ci-local`; ทุกที่ที่ยังพูดถึง CI บน GitHub บอกว่าไม่ต้องมีแถวนั้น หรือเป็นหัวข้อขั้นตอนหลัง push |
| CI ในเครื่อง | `node scripts/ci-local.mjs` | Pass | รันกับไฟล์ชุดสุดท้าย (หลังปิด spec และเพิ่มแถว RETRO): `ผ่านทุก job (2 job)` exit 0 ใน 49 วินาที (ครั้งแรก 93 วินาที) — 131 ไฟล์ แปลง CRLF 108; verify: npm ci 503 packages, typecheck, lint, test 18 files/154 tests, build; docs: test 30 + 12, ตัวตรวจเอกสาร (ลิงก์ 86, spec 15); โฟลเดอร์ชั่วคราวถูกลบหมด |

## Loop log

| Round | Change / finding | Validation result | Next decision |
| --- | --- | --- | --- |
| 0 | session หลักส่งงานนี้มา (2026-12-08) ตามข้อเสนอในแถว RETRO ของ qms-1; สำรวจพบ: `core.autocrlf=true` (108 ไฟล์เป็น CRLF ในเครื่อง), PowerShell ไม่มี `bash` ใน PATH แต่มี `C:/Program Files/Git/bin/bash.exe`, job qms ใน branch QMS ใช้ `defaults.run.working-directory`, main ในเครื่องนำ origin/main 1 commit (spec 11 ยังไม่ push) | — | Implement |
| 1 | `scripts/ci-local.mjs`, `scripts/ci-local.test.mjs` (12 เคส), ขั้น test และ comment ใน `verify.yml`, กติกาใน 8 ไฟล์ | test 12/12 และ mutation จับได้ 12/12; probe ไม่ผ่านตามคาด; check-docs test 30/30; ทุก job ผ่านกับไฟล์ชุดสุดท้าย (แถว `CI ในเครื่อง`); หลังบันทึกผลนั้นลงไฟล์นี้ รัน `node scripts/ci-local.mjs docs` และ `node scripts/check-docs.mjs` อีกครั้ง ผ่าน | จบงาน |

## Remaining risk

- ยังไม่เคยรันบน GitHub: ขั้น "Test CI local runner" สร้าง git repo ชั่วคราวและเรียก `bash`, `touch`, `printf` ซึ่ง `ubuntu-latest` มีครบ — ยืนยันตามขั้นตอน "หลัง push" ใน `docs/HUMAN_CHECKS.md`
- ความต่างที่เหลือกับ GitHub: Windows กับ ubuntu (binary ที่ npm ติดตั้ง, ระบบไฟล์ไม่สนตัวพิมพ์ — ลิงก์ใน markdown มี check-docs ตรวจตัวพิมพ์อยู่แล้ว), Node รุ่นย่อย, สำเนาไม่มี `.git` (ถ้าวันหน้ามีขั้นที่เรียก git จะไม่ผ่านในเครื่อง), ไฟล์ skip-worktree/sparse checkout ไม่ถูก export
- ไฟล์ untracked ที่ไม่ถูก ignore ถูกนับว่าจะ commit แบบ `git add -A`: checkout หลักมี 12 ไฟล์แบบนี้ (เช่น `package.json` ที่ root ของ nutrition API) — ถ้ารันจากที่นั่น ผลจะรวมไฟล์เหล่านั้นด้วย
- ตัวอ่าน YAML ตั้งใจให้แคบ: เพิ่ม `run: |`, `if:`, `env:` หรือ action อื่นใน `verify.yml` เมื่อไหร่ ต้องเพิ่มใน `scripts/ci-local.mjs` พร้อม test ในงานเดียวกัน (CI บังคับผ่าน test ที่อ่าน `verify.yml` จริง)

## ตรวจโดยคน

None

## Human decision needed

1. [openloops-11-eslint](2026-10-29-openloops-11-eslint.md) ยัง `กำลังทำ` เพราะ AC3 รอ "CI บน GitHub ผ่าน" และ commit `25d8192` ยังไม่ได้ push — ทางเลือก: push แล้วดูผลตามขั้นตอนหลัง push แล้วปิด spec 11 (แนะนำ เพราะ AC3 เขียนถึง GitHub ตรง ๆ) หรือปรับ AC3 ให้ใช้แถว `CI ในเครื่อง` ตามกติกาใหม่ (ผลวันนี้ขั้น Lint ผ่านแล้ว)
2. แถว RETRO ของ qms-1 ใน branch `claude/qms-development-ede90e` ยังเขียนว่า "ยังไม่ปรับ — รอผู้ใช้ตัดสินใจ" — เมื่อรวมงานนี้แล้วให้เปลี่ยนเป็น "ปรับแล้ว" พร้อมลิงก์มาที่ spec นี้ และให้ qms-1 ใช้แถว `CI ในเครื่อง` แทน `Not run` (ci-local อ่าน job qms ได้แล้ว) — ลองรวมในสำเนา (`git merge-file` กับฐาน `25d8192`): `verify.yml` รวมได้ไม่ชนและ ci-local อ่านผลรวมได้ครบ 3 job; `docs/HUMAN_CHECKS.md` ชน 1 จุดที่บรรทัดบอกโฟลเดอร์ (ใช้บรรทัดของ QMS แล้วเก็บหัวข้อ "หลัง push" ไว้); `docs/RETRO.md` ชน 1 จุดเพราะต่อท้ายตารางทั้งคู่ (เก็บทั้งสองแถว)
3. push และรวมเข้า main รอคำสั่งผู้ใช้ (ผู้ใช้สั่ง commit แล้วเมื่อ 2026-12-08 บน branch `claude/quirky-archimedes-dc1bca`)
