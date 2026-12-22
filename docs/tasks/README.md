# Task specs

เก็บ spec ของงานที่กำลังทำหรือเพิ่งเสร็จในโฟลเดอร์นี้ โดยตั้งชื่อแบบ `YYYY-MM-DD-ชื่อสั้น.md`

ก่อนเปิด spec ใหม่ รัน `node scripts/wip.mjs` ดูว่าเรื่องเดียวกันหรือเลขเดียวกันมีใน worktree อื่นแล้วหรือไม่
เริ่มจากคัดลอก [TASK_SPEC.md](../../templates/TASK_SPEC.md) แล้วกรอก Outcome และ Acceptance criteria ก่อนสั่ง AI ทำงาน
ดูตัวอย่างที่กรอกครบแล้วได้ที่ [EXAMPLE-fix-readme-broken-link.md](EXAMPLE-fix-readme-broken-link.md)

งานที่ใหญ่กว่า 1 พื้นที่หลัก หรือเกณฑ์รับงานเกิน ~7 ข้อ ให้แตกเป็นหลาย spec ย่อยตามหัวข้อ "Scale" ใน [LOOP_WORKFLOW.md](../LOOP_WORKFLOW.md)
ก่อนจบทุก spec: ตั้ง `Status:`, คัดลอกข้อตรวจโดยคนไปที่ [HUMAN_CHECKS.md](../HUMAN_CHECKS.md), บันทึก [RETRO.md](../RETRO.md) ตามเงื่อนไขในหัวข้อ "Retro" ของ [LOOP_WORKFLOW.md](../LOOP_WORKFLOW.md) แล้วรัน `node scripts/ci-local.mjs` (บันทึกเป็นแถว `CI ในเครื่อง`) และ `node scripts/check-docs.mjs` ให้ผ่าน
