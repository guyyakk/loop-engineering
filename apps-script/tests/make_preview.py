"""สร้างไฟล์ HTML สำหรับเปิดฟอร์มในเบราว์เซอร์ธรรมดา เพื่อทดสอบ UI โดยไม่ต้อง deploy

FormUi.html เรียก google.script.run ซึ่งมีเฉพาะตอนรันบน Apps Script
สคริปต์นี้จึงแทรก stub ของ google.script.run เข้าไปก่อนโค้ดจริง แล้วเขียนเป็นไฟล์ใหม่

วิธีใช้:  python tests/make_preview.py [ไฟล์ปลายทาง]
"""
import io
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', 'FormUi.html')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'preview.html')

STUB = """
<script>
// ---- stub ของ google.script.run สำหรับทดสอบ UI เท่านั้น ----
var CALLS = [];
var FAKE_CTX = { build: '2026-09-17 22:50', duplicate_names: [] };
var FAKE_PEOPLE = [
  // ชื่อสมมติทั้งหมด ไม่ใช่รายชื่อพนักงานจริง
  { name: 'Anong Saelim', department: 'QA&QC' }, { name: 'Boonsri Chaiyo', department: 'QC' },
  { name: 'Chanida Rattanakul', department: 'QC' }, { name: 'Duangjai Meesuk', department: 'QC' },
  { name: 'Ekkachai Thongdee', department: 'QC' }, { name: 'Fasai Wongsiri', department: 'QA' },
  { name: 'Gamon Prasert', department: 'QA' }, { name: 'Hathai Boonma', department: 'PD' },
  { name: 'Itsara Kaewkla', department: 'PD' }, { name: 'Jirayu Somboon', department: 'IT' },
  { name: 'Kanya Phromma', department: 'IT' }, { name: 'Lamai Srisuk', department: 'WH' },
  { name: 'Manop Inthong', department: 'Plant Manager' }, { name: 'Guest', department: '' }
];
var FAKE_IMAGE = {
  title: 'ทบทวนผล Elemental Impurity', date: '17 ก.ย. 2026', time: '10:00–11:30', location: 'ห้องประชุม 12502',
  chair: 'Anong S.', note_taker: 'Boonsri C.',
  attendees: ['Anong S.', 'Boonsri C.', 'Chanida R.', 'Duangjai M.', 'Guest'], absentees: [],
  agenda: ['ทบทวนงานค้างจากครั้งก่อน', 'ผลตรวจ ICP-MS batch 2609'],
  decisions: ['อนุมัติสั่งซื้อคอลัมน์ HPLC ล็อตใหม่'], issues: [],
  next_date: '24 ก.ย. 2026', next_time: '10:00', meeting_id: 'MOM-2026-001', revised_at: '',
  items: [
    { task: 'ส่งใบเสนอราคาคอลัมน์ HPLC ให้ฝ่ายจัดซื้อ', owner: 'Boonsri C.', due: '30 ก.ย. 2026', urgency: 'soon', need: 'รออนุมัติงบ' },
    { task: 'สรุปผล OOS ของ batch 2609 พร้อมแนบ chromatogram', owner: 'Chanida R.', due: '24 ต.ค. 2026', urgency: 'mid', need: '' },
    { task: 'ทบทวน SOP การสอบเทียบเครื่องชั่งประจำปี', owner: 'Duangjai M.', due: '30 พ.ย. 2026', urgency: 'later', need: '' }
  ]
};

// google.script.run ของจริงคืนอ็อบเจ็กต์ใหม่ทุกครั้งที่เข้าถึง ทำให้เรียกหลายคำสั่งพร้อมกันได้
// สตับจึงต้องใช้ getter ไม่งั้น handler ของคำสั่งที่เรียกทีหลังจะไปทับของคำสั่งแรก
var google = { script: { get run() { return makeApi(); } } };

function makeApi() {
  var h = {};
  function later(fn) { setTimeout(fn, 60); }
  var api = {
    withSuccessHandler: function (f) { h.s = f; return api; },
    withFailureHandler: function (f) { h.e = f; return api; },

    formInit: function () {
      CALLS.push('formInit');
      later(function () {
        h.s({
          people: FAKE_PEOPLE,
          meeting: { meeting_id: '', title: '', date: '2026-09-08', start_time: '', end_time: '',
                     location: '', chair: '', note_taker: '', attendees: [], agenda: '', decisions: '',
                     open_issues: '', next_meeting_at: '', sent: false },
          items: []
        });
      });
    },

    formSave: function (p, check) {
      CALLS.push('formSave:' + (p.items || []).length);
      later(function () {
        h.s({ meeting_id: 'MOM-2026-001', saved_at: '10:12:33',
              item_count: (p.items || []).length, errors: [], warnings: [] });
      });
    },

    webInit: function () {
      CALLS.push('webInit');
      var api2 = makeApi();
      api2.withSuccessHandler(function (data) {
        h.s(Object.assign(data, FAKE_CTX));
      }).formInit();
    },

    webStartNew: function () {
      CALLS.push('webStartNew');
      later(function () {
        h.s({
          people: FAKE_PEOPLE,
          meeting: { meeting_id: 'MOM-2026-002', title: '', date: '2026-09-09', start_time: '', end_time: '',
                     location: '', chair: '', note_taker: '', attendees: [], agenda: '', decisions: '',
                     open_issues: '', next_meeting_at: '', sent: false },
          items: []
        });
      });
    },

    webAddPerson: function (p) {
      CALLS.push('webAddPerson:' + p.name);
      later(function () {
        const exists = FAKE_PEOPLE.some(function (x) { return x.name === p.name.trim(); });
        if (!exists) FAKE_PEOPLE.push({ name: p.name.trim(), department: p.department || '' });
        h.s({ status: exists ? 'exists' : 'added', name: p.name.trim(),
              has_email: !!p.email, people: FAKE_PEOPLE });
      });
    },

    webPreview: function (p) {
      CALLS.push('webPreview:' + (p.items || []).length);
      later(function () {
        var errors = [];
        if (!p.title) errors.push('ยังไม่ได้กรอก ชื่อการประชุม (title)');
        if (!(p.attendees || []).length) errors.push('ยังไม่ได้กรอกผู้เข้าร่วม (attendees)');
        (p.items || []).forEach(function (it, i) {
          if (!it.owner) errors.push('งานแถวที่ ' + (i + 1) + ': ยังไม่ได้ระบุผู้รับผิดชอบ (owner)');
        });
        h.s({
          meeting_id: 'MOM-2026-001', errors: errors,
          warnings: errors.length ? [] : ['ผู้เข้าร่วม "แขกรับเชิญ" ไม่มีในชีต people'],
          already_closed: false, closed_at: '', decision_count: String(p.decisions || '').split(String.fromCharCode(10)).filter(Boolean).length,
          item_count: (p.items || []).length
        });
      });
    },

    webFinish: function (p) {
      CALLS.push('webFinish:' + (p.items || []).length);
      later(function () {
        h.s({
          ok: true, meeting_id: 'MOM-2026-001', errors: [], warnings: [],
          already_closed: false, closed_at: '17 ก.ย. 2026 11:30',
          image: FAKE_IMAGE,
          line_text: '📋 สรุปประชุม: ทดสอบระบบ\\n🗓 8 ก.ย. 2026\\n\\n📌 งานที่ต้องทำ (1)\\n1. Anong S. — ทดสอบ · ครบ 10 ก.ย. 2026'
        });
      });
    },

    webSaveImage: function (p) {
      CALLS.push('webSaveImage:' + p.meeting_id + ':' + String(p.data).slice(0, 22) + ':' + p.data.length);
      later(function () {
        h.s({ url: 'https://drive.google.com/file/d/fake/view', name: p.meeting_id + '_20260917-113000.png' });
      });
    }
  };
  return api;
}
</script>
"""


def main():
    html = io.open(SRC, encoding='utf-8').read()
    if '<script>' not in html:
        raise SystemExit('ไม่พบ <script> ใน FormUi.html')
    html = html.replace('<script>', STUB.strip() + '\n<script>', 1)
    html = html.replace('<title>', '<title>[PREVIEW] ', 1)
    # ของจริง doGet() เติม viewport ให้ (WebApp.gs) ถ้าพรีวิวไม่มี มือถือจะเรนเดอร์กว้างเท่าจอคอม ทดสอบผิด
    html = html.replace('<meta charset="utf-8">',
                        '<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">', 1)
    io.open(OUT, 'w', encoding='utf-8', newline='\n').write(html)
    sys.stdout.write('wrote ' + OUT + '\n')
    sys.stdout.write('script blocks: %d\n' % len(re.findall(r'<script>', html)))


if __name__ == '__main__':
    main()
