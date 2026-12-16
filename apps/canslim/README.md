# CANSLIM prelim

ต้นแบบระบบกรองหุ้นตามสูตร CANSLIM ของ William O'Neil และหาฐานรูปถ้วยมีด้าม (cup with handle) พร้อมจุดเข้า (pivot) และ stop loss 7–8%
spec: [canslim-prelim](../../docs/tasks/2026-12-14-canslim-prelim.md), [canslim-us-data](../../docs/tasks/2026-12-16-canslim-us-data.md)

> เครื่องมือเพื่อการเรียนรู้สูตรเท่านั้น ไม่ใช่คำแนะนำการลงทุน ไม่รับประกันกำไร

ต้องมี Node 22 ขึ้นไป ไม่ต้องติดตั้ง package

```bash
node bin/canslim.js --demo                       # ข้อมูลสังเคราะห์ DEMO-* (หุ้นสมมติ)
node bin/canslim.js --demo --html report.html    # หน้า HTML พร้อมกราฟ
node bin/canslim.js my-data.json --html report.html
node --test                                      # test ทั้งหมด (ไม่ใช้เน็ต)
```

## ข้อมูลจริงหุ้นสหรัฐ

```bash
node bin/canslim.js fetch AAPL MSFT NVDA --out data/us.json --html data/us.html
node bin/canslim.js fetch --list my-tickers.txt --out data/us.json   # ticker คั่นด้วยเว้นวรรค จุลภาค หรือขึ้นบรรทัด
node bin/canslim.js data/us.json --html data/us.html                 # รันซ้ำจากไฟล์ที่ดึงไว้ ไม่ใช้เน็ต
```

- ราคาและวันแตกพาร์จาก Yahoo Finance (ไม่ใช่ API ทางการ เงื่อนไขให้ใช้ส่วนตัว — โฟลเดอร์ `data/` จึงไม่ลง git); ดัชนีสำหรับข้อ M คือ `^GSPC` เปลี่ยนได้ด้วย `--market`
- EPS (ข้อ C, A) จาก SEC EDGAR: คัดลอก [.env.example](.env.example) เป็น `.env` แล้วใส่ชื่อ เว้นวรรค อีเมลของคุณ (SEC กำหนดให้โปรแกรมบอกผู้ติดต่อ; `.env` ไม่ลง git) — ไม่ใส่ก็ดึงราคาได้ แต่ C, A เป็น `?`
- ไตรมาส 4 คำนวณจากรายปี − 3 ไตรมาส (มี `*` ในรายงาน); EPS ที่ยื่นก่อนแตกพาร์ถูกปรับให้เป็นจำนวนหุ้นปัจจุบัน
- ข้อ I (กองทุนถือ) ยังเป็น `?`; ข้อ L จัดอันดับเฉพาะหุ้นในรายการที่ดึง
- exit 0 ได้ครบ, 1 มี ticker ที่ดึงไม่ได้, 2 คำสั่งผิด; ไม่เกิน 100 ticker ต่อครั้ง

รูปแบบไฟล์ข้อมูลอยู่ใน comment ต้นไฟล์ [src/input.js](src/input.js) — ราคาเรียงจากเก่าไปใหม่, ข้อมูลที่ไม่มี (งบ, กองทุนถือ, ดัชนีตลาด) แสดงเป็น `?` ไม่ใช่ผ่านหรือไม่ผ่าน

| ไฟล์ | ทำอะไร |
| --- | --- |
| [src/canslim.js](src/canslim.js) | เกณฑ์ C A N S L I M |
| [src/pattern.js](src/pattern.js) | หา cup with handle, pivot, โซนซื้อ, stop loss (ค่าตั้งต้นใน `PATTERN`) |
| [src/report.js](src/report.js) | รายงานข้อความและ HTML |
| [src/fetch.js](src/fetch.js) | คำสั่ง `fetch`: รวมราคา + EPS เป็นไฟล์ข้อมูล |
| [src/sources/yahoo.js](src/sources/yahoo.js) | ราคารายวัน, ตัดแท่งที่ตลาดยังไม่ปิด, วันแตกพาร์ |
| [src/sources/sec.js](src/sources/sec.js) | EPS รายไตรมาส/ปี, ไตรมาส 4, ปรับแตกพาร์ |
| [src/http.js](src/http.js) | เรียก JSON พร้อม timeout และลองใหม่ |
| [src/synthetic.js](src/synthetic.js) | ข้อมูลสังเคราะห์สำหรับ demo และ test |

ยังไม่ทำ: ข้อ I จาก 13F, แจ้งเตือน, ส่งคำสั่งซื้อขาย
