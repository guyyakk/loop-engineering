/**
 * Config.gs — ค่าคงที่และการตั้งค่าของระบบ MOM
 *
 * ค่าที่เปลี่ยนบ่อยหรือเป็นข้อมูลเฉพาะองค์กร เก็บใน Script Properties
 * (Apps Script editor → Project Settings → Script Properties)
 * ห้าม hardcode ข้อมูลจริงหรือ secret ลงในไฟล์นี้ เพราะไฟล์นี้ถูก commit ลง repo
 */

var SHEET = {
  MEETINGS: 'meetings',
  ITEMS: 'action_items',
  PEOPLE: 'people'
};

var STATUS = {
  DRAFT: 'draft',
  SENT: 'sent'
};

var ITEM_STATUS = ['Open', 'In progress', 'Blocked', 'Done'];
var PRIORITY = ['High', 'Medium', 'Low'];

/** ค่าเริ่มต้นของ Script Properties */
var DEFAULTS = {
  IMAGE_FOLDER_ID: '',          // ว่าง = สร้างโฟลเดอร์ "MOM images" ให้อัตโนมัติ
  USE_BUDDHIST_YEAR: 'false',   // true = แสดงปี พ.ศ.
  MIN_TASK_LENGTH: '0',         // 0 = ไม่จำกัดความยาวชื่องาน / ใส่ตัวเลข = เตือน (ไม่บล็อก) เมื่อสั้นกว่านั้น
  SUMMARY_LINK: '',             // ลิงก์สรุปฉบับเต็ม (เช่น ลิงก์ชีต) ใส่ท้ายข้อความ LINE
  SPREADSHEET_ID: ''            // บันทึกอัตโนมัติตอนตั้งค่าเริ่มต้น ใช้ตอนรันจาก Web App
};

function props_() {
  return PropertiesService.getScriptProperties();
}

/**
 * อ่าน Script Properties ครั้งเดียวต่อหนึ่งรอบการทำงาน
 * fmtDate_ เรียก config ทุกครั้งที่แสดงวันที่ ถ้าอ่านจากบริการทุกครั้ง การสร้างรูปหนึ่งรูปจะเรียกเป็นสิบรอบ
 */
var PROPS_CACHE = null;

function cfg_(key) {
  if (!PROPS_CACHE) PROPS_CACHE = props_().getProperties();
  var v = PROPS_CACHE[key];
  return (v === undefined || v === null || v === '') ? (DEFAULTS[key] || '') : v;
}

function setCfg_(key, value) {
  props_().setProperty(key, String(value));
  if (PROPS_CACHE) PROPS_CACHE[key] = String(value);
}

function cfgBool_(key) {
  return String(cfg_(key)).toLowerCase() === 'true';
}

function cfgInt_(key) {
  var n = parseInt(cfg_(key), 10);
  return isNaN(n) ? parseInt(DEFAULTS[key], 10) : n;
}

function tz_() {
  return Session.getScriptTimeZone() || 'Asia/Bangkok';
}
