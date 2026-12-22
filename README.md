# Loop Engineering Starter Kit

ชุดเริ่มต้นนี้ช่วยให้ใช้ AI ทำงานวิศวกรรมแบบเป็นวงรอบ: ระบุผลลัพธ์ให้ชัด → ลงมือทำ → ตรวจด้วยหลักฐาน → แก้เฉพาะสิ่งที่ตรวจพบ → ให้คนตัดสินใจก่อนเผยแพร่

## เริ่มงานหนึ่งชิ้น

1. คัดลอก `templates/TASK_SPEC.md` ไปที่ `docs/tasks/<ชื่อสั้น ๆ>.md` แล้วกรอกให้ครบ
2. เปิดงานกับ AI coding agent ที่ใช้ (เช่น Claude Code, Codex, Cursor) โดยแนบไฟล์ spec และใช้ข้อความใน `templates/BUILD_PROMPT.md`
3. ตรวจผลลัพธ์ตาม `docs/LOOP_WORKFLOW.md` และบันทึกหลักฐานในส่วน Validation ของ spec
4. ก่อนเปิด PR ให้ใช้ `templates/REVIEW_PROMPT.md` ตรวจอีกรอบ

เริ่มจากงานเล็กที่มีเกณฑ์รับงาน 3–7 ข้อก่อน แล้วปรับกระบวนการจากผลจริงของทีม

## หลักตัดสินใจ

- การเปลี่ยนแปลงจะถือว่าสำเร็จเมื่อเกณฑ์รับงานทุกข้อมีหลักฐานรองรับ
- AI แก้ได้สูงสุด 3 รอบต่อหนึ่งงาน หากยังไม่ผ่านให้สรุป blocker และถามคน
- ห้าม deploy, merge, หรือเปลี่ยนข้อมูลจริงโดยไม่มีการยืนยันจากคน
- บันทึกคำสั่งตรวจและผลที่ได้เสมอ เพื่อให้ทำซ้ำและ review ได้
- ส่วนที่ AI ตรวจเองไม่ได้รวมอยู่ใน [docs/HUMAN_CHECKS.md](docs/HUMAN_CHECKS.md) และทุกครั้งที่ loop ไม่ราบรื่นต้องบันทึกใน [docs/RETRO.md](docs/RETRO.md)
- กติกาที่ตรวจด้วยเครื่องได้ถูกตรวจด้วย `node scripts/check-docs.mjs` ทั้งในเครื่องและใน CI — ดูหัวข้อ "ตรวจกติกาด้วยเครื่อง" ใน [docs/LOOP_WORKFLOW.md](docs/LOOP_WORKFLOW.md)
- ก่อนเริ่มงานใหม่ใช้ `node scripts/wip.mjs` ดูงานค้างของทุก worktree ในเครื่อง — กันทำงานซ้ำ และเตือนงานที่เสร็จแล้วแต่ยังไม่ commit
- ก่อน push ใช้ `node scripts/ci-local.mjs` รันทุก job ของ CI บนสำเนาไฟล์ที่จะ commit เป็นหลักฐานใน spec — ผลบน GitHub ดูหลัง push ตาม [docs/HUMAN_CHECKS.md](docs/HUMAN_CHECKS.md)

ดูรายละเอียดได้ที่ [docs/LOOP_WORKFLOW.md](docs/LOOP_WORKFLOW.md)
