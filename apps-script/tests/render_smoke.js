/**
 * เทสต์ตัววาดรูปสรุปใน FormUi.html โดยไม่ต้องเปิดเบราว์เซอร์
 *
 * ดึงเฉพาะส่วน "รูปสรุป" ออกมารันกับ canvas ปลอมที่วัดความกว้างตัวอักษรแบบประมาณ
 * แล้วตรวจสิ่งที่พังได้จริงตอนเนื้อหาเปลี่ยน: ข้อความล้นขอบรูป ล้นข้ามคอลัมน์ ตัดคำไทยผิด
 * และความสูงตอนวัดกับตอนวาดไม่ตรงกัน (ทำให้ท้ายรูปถูกตัดหรือมีพื้นที่ว่างเกิน)
 *
 * วิธีใช้:  node tests/render_smoke.js
 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'FormUi.html'), 'utf8');
const START = '/* ======================================================================\n   รูปสรุป';
const END = '/* ---- เลือกสีและบันทึก ---- */';
const a = html.indexOf(START), b = html.indexOf(END);
if (a < 0 || b < 0) throw new Error('หาส่วนตัววาดรูปใน FormUi.html ไม่เจอ (ตัวคั่นหายไป?)');

const sandbox = { window: { Intl }, Intl, document: {}, localStorage: { getItem: () => null }, console };
vm.createContext(sandbox);
vm.runInContext(html.slice(a, b), sandbox, { filename: 'FormUi.html#render' });

/** canvas ปลอม: ตัวอักษรกว้าง 0.55 เท่าของขนาดฟอนต์ (ประมาณฟอนต์ไทยทั่วไป) และจดทุกอย่างที่วาด */
function fakeCtx() {
  const ctx = {
    font: '400 28px x', fillStyle: '', strokeStyle: '', lineWidth: 1, textAlign: 'left', textBaseline: 'middle',
    texts: [], rects: [],
    measureText(t) { return { width: String(t).length * parseFloat(/(\d+)px/.exec(this.font)[1]) * 0.55 }; },
    fillText(t, x, y) {
      const w = this.measureText(t).width;
      const left = this.textAlign === 'right' ? x - w : this.textAlign === 'center' ? x - w / 2 : x;
      this.texts.push({ t, x: left, r: left + w, y, color: this.fillStyle });
    },
    fillRect(x, y, w, h) { this.rects.push({ x, y, w, h, color: this.fillStyle }); },
    createLinearGradient() { return { addColorStop() {} }; },
    beginPath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, closePath() {}, fill() {}, stroke() {}
  };
  return ctx;
}

const THEME = sandbox.THEMES[0];
const W = sandbox.IMG_W, LEFT = sandbox.IMG_LEFT;

// ประชุมที่มีครบทุกส่วนของเทมเพลต (ชื่อและเนื้อหาสมมติทั้งหมด)
const model = {
  title: 'WEEKLY QC MEETING', date: '26 ต.ค. 2026', time: '14:10–16:05', location: 'ห้องประชุม A',
  chair: 'Anong S.', note_taker: 'Boonsri C.',
  attendees: ['Jirayu S.', 'Kanya P.', 'Fasai W.', 'Gamon P.', 'Anong S.', 'Duangjai M.',
              'Boonsri C.', 'Hathai B.', 'Guest', 'PD'],
  absentees: [],
  agenda: ['ทบทวนผลการสอบเทียบเครื่องมือในห้องปฏิบัติการประจำไตรมาสนี้'],
  decisions: ['มอบหมายผู้รับผิดชอบดำเนินการตามรายการที่ 1–4'],
  issues: [],
  next_date: '26 พ.ย. 2026', next_time: '14:00', meeting_id: 'MOM-2026-004', revised_at: '',
  items: [
    { task: 'ทบทวนขั้นตอนการสอบเทียบ Balance ทุกเครื่อง และสรุปรายการที่ต้องปรับปรุงให้ทันรอบ Audit ครั้งถัดไป',
      owner: 'Kanya P.', due: '19 พ.ย. 2026', urgency: 'soon', need: 'เครื่องชั่งในห้องปฏิบัติการทั้งหมด' },
    { task: 'จัดทำตารางบำรุงรักษาเครื่องมือประจำปี พร้อมระบุผู้รับผิดชอบของแต่ละเครื่อง',
      owner: 'Kanya P.', due: '19 พ.ย. 2026', urgency: 'soon', need: 'รวมถึงเครื่องที่จะติดตั้งใหม่' },
    { task: 'สั่งซื้อสารมาตรฐานชุดใหม่ให้ครบ', owner: 'Duangjai M.', due: '26 พ.ย. 2026', urgency: 'mid', need: '' },
    { task: 'รวมผลสอบเทียบของแต่ละเครื่องไว้ในตารางเดียว พร้อมระบุวันที่เป้าหมายของแต่ละกิจกรรมในไฟล์สรุปผล และแก้ไขเอกสารวิธีปฏิบัติงานให้ตรงกัน',
      owner: 'Boonsri C.', due: '31 ธ.ค. 2026', urgency: 'later', need: 'ครอบคลุมทุกเครื่องในห้องปฏิบัติการ' }
  ]
};

function draw(m) {
  const dry = fakeCtx();
  const h = sandbox.drawSummary(dry, m, THEME, false, 0);
  const ctx = fakeCtx();
  const h2 = sandbox.drawSummary(ctx, m, THEME, true, h);
  return { h, h2, ctx, dryDrew: dry.texts.length + dry.rects.length };
}

const checks = [];
function check(name, pass, detail) { checks.push([name, !!pass, detail]); }

const base = draw(model);
const texts = base.ctx.texts;
const bodyTop = (() => {
  // ขอบล่างของแถวบทบาท = เส้นเต็มความกว้างเส้นที่สอง (เส้นแรกคือพื้นหลังแถวบทบาท)
  const full = base.ctx.rects.filter((r) => r.x === 0 && r.w === W && r.h === 2);
  return full.length ? full[0].y + 2 : 0;
})();

check('รอบวัดกับรอบวาดได้ความสูงเท่ากัน และรอบวัดไม่วาดอะไรเลย',
  base.h === base.h2 && base.dryDrew === 0, base.h + ' vs ' + base.h2 + ', วาดตอนวัด ' + base.dryDrew);

const outside = texts.filter((t) => t.x < 0 || t.r > W + 0.5);
check('ไม่มีข้อความล้นขอบซ้าย/ขวาของรูป', outside.length === 0, outside.map((t) => t.t).join(' | '));

const leftCol = texts.filter((t) => t.y > bodyTop && t.x < LEFT && t.y < base.h - 105);
const spill = leftCol.filter((t) => t.r > LEFT - 20);
check('ข้อความคอลัมน์ซ้ายไม่ล้นข้ามเข้าตารางงาน', leftCol.length > 10 && spill.length === 0,
  spill.map((t) => t.t + '→' + Math.round(t.r)).join(' | '));

const xOwner = W - sandbox.IMG_PAD - 430, xDue = W - sandbox.IMG_PAD - 192;
const taskTexts = texts.filter((t) => t.y > bodyTop && t.x >= LEFT && t.x < xOwner && t.y < base.h - 105);
const taskSpill = taskTexts.filter((t) => t.r > xOwner - 10);
check('ข้อความงานและหมายเหตุไม่ล้นเข้าช่องผู้รับผิดชอบ', taskTexts.length > 8 && taskSpill.length === 0,
  taskSpill.map((t) => t.t).join(' | '));

const ownerSpill = texts.filter((t) => t.x >= xOwner - 1 && t.x < xDue - 1 && t.r > xDue - 5 &&
  t.y > bodyTop && t.y < base.h - 105);
check('ชื่อผู้รับผิดชอบไม่ล้นเข้าช่องกำหนดเสร็จ', ownerSpill.length === 0, ownerSpill.map((t) => t.t).join(' | '));

const dues = texts.filter((t) => / 2026$/.test(t.t) && t.x === xDue);
check('สีวันครบกำหนดตามความเร่งด่วน (แดง/ส้ม/สีหลัก)',
  dues.length === 4 && dues[0].color === sandbox.C_SOON && dues[2].color === sandbox.C_MID &&
  dues[3].color === THEME.main, dues.map((d) => d.color).join(','));

const all = texts.map((t) => t.t).join('\n');
check('มีครบทุกส่วนของเทมเพลต',
  ['WEEKLY QC MEETING', 'สรุปการประชุม', 'วันที่ 26 ต.ค. 2026', 'เวลา 14:10–16:05 น.', 'ห้องประชุม A',
   'ประธาน', 'ผู้บันทึกการประชุม', 'ผู้เข้าร่วมประชุม', 'วาระการประชุม', 'มติที่ประชุม',
   'ประเด็นค้าง / ความเสี่ยง', 'สิ่งที่ต้องดำเนินการ', '4 รายการ', 'รายละเอียดงาน', 'ผู้รับผิดชอบ',
   'กำหนดเสร็จ', 'หมายเหตุ:', 'ประชุมครั้งถัดไป', '26 พ.ย. 2026 เวลา 14:00 น.', 'เลขที่ MOM-2026-004']
    .every((k) => all.indexOf(k) > -1));
check('หัวข้อที่ไม่มีข้อมูลขึ้น "• ไม่มี" แทนการเว้นว่าง', texts.some((t) => t.t === '• ไม่มี' && t.color === sandbox.C_MUTE));
check('ฉบับแก้ไขขึ้นท้ายรูปเฉพาะเมื่อมีค่า',
  all.indexOf('ฉบับแก้ไข') === -1 &&
  draw(Object.assign({}, model, { revised_at: '27 ต.ค. 2026 09:00' })).ctx.texts.some((t) => /^ฉบับแก้ไข 27 ต.ค./.test(t.t)));

const many = draw(Object.assign({}, model, {
  items: Array.from({ length: 30 }, (_, i) => Object.assign({}, model.items[i % 4])),
  attendees: Array.from({ length: 40 }, (_, i) => 'Person' + i + ' X.')
}));
check('งานและคนเยอะขึ้น รูปยาวขึ้นแทนการย่อหรือทิ้งเนื้อหา',
  many.h > base.h * 2.5 && many.ctx.texts.filter((t) => t.x === xDue && / 2026$/.test(t.t)).length === 30,
  Math.round(many.h));
check('ชื่อประชุมยาวมาก ตัดหลายบรรทัดและไม่ล้นขอบ',
  (() => {
    const r = draw(Object.assign({}, model, { title: 'ทบทวนผลการสอบเทียบและการบำรุงรักษาเครื่องมือทุกเครื่องในห้องปฏิบัติการควบคุมคุณภาพประจำไตรมาส' }));
    const titles = r.ctx.texts.filter((t) => t.color === '#ffffff' && t.y < 300 && t.x === sandbox.IMG_PAD);
    return titles.length >= 2 && r.ctx.texts.every((t) => t.r <= W + 0.5);
  })());

// ---- ตัดคำไทย
const ctx = fakeCtx();
ctx.font = '400 28px x';
const thai = 'ทบทวนขั้นตอนการสอบเทียบ Balance ทุกเครื่อง และสรุปรายการที่ต้องปรับปรุงให้ทันรอบ Audit ครั้งถัดไป';
const lines = sandbox.wrapText(ctx, thai, 300, 300);
check('ตัดบรรทัดภาษาไทยที่ขอบเขตคำ ไม่หักกลางคำ และไม่ทำข้อความหาย',
  lines.length > 2 && lines.every((l) => ctx.measureText(l).width <= 300) &&
  lines.join('').replace(/\s/g, '') === thai.replace(/\s/g, '') &&
  lines.every((l) => !/^[ะ-ฺๅ็-๎]/.test(l)), lines.join(' / '));
check('ตัวสำรองตอนไม่มี Intl.Segmenter ไม่แยกสระ/วรรณยุกต์ออกจากพยัญชนะ',
  sandbox.charPieces('เก่งที่สุด').join('|') === 'เก่|ง|ที่|สุ|ด');
check('บรรทัดเดียวยาวเกินตัดท้ายเป็น …',
  (() => { const t = sandbox.fitText(ctx, 'Very long name that cannot fit', 200); return /…$/.test(t) && ctx.measureText(t).width <= 200; })());

// ---- สี
check('สีที่เลือกเองถ้าอ่อนเกิน จะเข้มขึ้นจนตัวหนังสือขาวอ่านออก',
  sandbox.luminance(sandbox.themeFromColor('#ffeb3b').main) <= 0.2 &&
  sandbox.themeFromColor('#1565c0').main === '#1565c0');
check('ทุกสีสำเร็จรูปเข้มพอให้ตัวหนังสือขาวบนแถบหัวอ่านออก',
  sandbox.THEMES.every((t) => sandbox.luminance(t.main) <= 0.2 && sandbox.luminance(t.dark) <= 0.2));

console.log('\n===== ตัววาดรูปสรุป (canvas ปลอม) =====');
let fail = 0;
checks.forEach(([name, pass, detail]) => {
  if (!pass) fail++;
  console.log((pass ? '  PASS  ' : '  FAIL  ') + name + (pass || !detail ? '' : '   [' + detail + ']'));
});
console.log(fail === 0 ? '\nผ่านทั้งหมด ' + checks.length + ' ข้อ' : '\nไม่ผ่าน ' + fail + ' ข้อ');
process.exit(fail === 0 ? 0 : 1);
