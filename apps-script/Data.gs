/**
 * Data.gs — อ่านข้อมูลจากชีตและตรวจความถูกต้องก่อนส่ง
 *
 * กฎที่บังคับตั้งแต่แถวแรก (ดู docs/MOM_SYSTEM_DESIGN.md ข้อ 3):
 *  - owner ต้องมีและต้องเป็นคนเดียว
 *  - due_date ต้องมีและต้องไม่ย้อนหลังกว่าวันประชุม
 *  - task ต้องยาวกว่า 10 ตัวอักษร
 */

function ss_() {
  // เปิดจากในชีตจะได้ตัวสเปรดชีตตรง ๆ แต่ถ้าเรียกจาก Web App บางกรณีจะได้ null
  // จึงมี SPREADSHEET_ID ที่บันทึกไว้ตอนตั้งค่าเริ่มต้นเป็นตัวสำรอง
  var s = SpreadsheetApp.getActiveSpreadsheet();
  if (s) return s;
  var id = cfg_('SPREADSHEET_ID');
  if (id) return SpreadsheetApp.openById(id);
  throw new Error('หาสเปรดชีตไม่เจอ — เปิดชีตแล้วสั่ง MOM → ตั้งค่าเริ่มต้น หนึ่งครั้งเพื่อบันทึก SPREADSHEET_ID');
}

function ui_() {
  return SpreadsheetApp.getUi();
}

function sheet_(name) {
  var sh = ss_().getSheetByName(name);
  if (!sh) {
    throw new Error('ไม่พบชีตชื่อ "' + name + '" — สั่งเมนู MOM → ตั้งค่าเริ่มต้น (สร้าง/ซ่อมชีต) ก่อน');
  }
  return sh;
}

/**
 * cache การอ่านชีต ต่อหนึ่งรอบการทำงานเท่านั้น (Apps Script เริ่มใหม่ทุก request อยู่แล้ว)
 *
 * การบันทึกหนึ่งครั้งเดิมอ่านทั้งชีตซ้ำ 5 รอบ และการกดปิดประชุมอ่าน 9 รอบ
 * ทั้งหมดอยู่ในล็อก ยิ่งข้อมูลเยอะยิ่งถือล็อกนาน
 * ทุกจุดที่เขียนต้องล้าง cache ด้วย ไม่งั้นจะอ่านค่าเก่าหลังเขียนไปแล้ว
 */
var TABLE_CACHE = {};

function invalidateTable_(name) {
  if (name === undefined) {
    TABLE_CACHE = {};
    HEADER_CACHE = {};
  } else {
    delete TABLE_CACHE[name];
  }
}

/**
 * อ่านทั้งชีตเป็น array ของ object โดยใช้แถวแรกเป็นชื่อคีย์
 * แต่ละ object มี _row = เลขแถวจริงในชีต ไว้ใช้เขียนกลับและอ้างอิงใน error
 */
function readTable_(name) {
  if (TABLE_CACHE[name]) return TABLE_CACHE[name];
  var sh = sheet_(name);
  var values = sh.getDataRange().getValues();
  if (values.length < 2) return [];
  var headers = values[0].map(function (h) { return String(h).trim(); });
  var out = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    if (row.every(function (c) { return c === '' || c === null; })) continue; // ข้ามแถวว่าง
    var obj = { _row: r + 1 };
    for (var c = 0; c < headers.length; c++) {
      if (headers[c]) obj[headers[c]] = row[c];
    }
    out.push(obj);
  }
  TABLE_CACHE[name] = out;
  return out;
}

/** หาเลขคอลัมน์จากชื่อหัวตาราง (1-based) */
function colIndex_(name, header) {
  var sh = sheet_(name);
  var headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  for (var i = 0; i < headers.length; i++) {
    if (String(headers[i]).trim() === header) return i + 1;
  }
  throw new Error('ไม่พบคอลัมน์ "' + header + '" ในชีต "' + name + '"');
}

function setCell_(name, row, header, value) {
  sheet_(name).getRange(row, colIndex_(name, header)).setValue(value);
  invalidateTable_(name);
}

/* --------------------------------------------- เขียนชีตโดยอิงชื่อคอลัมน์ ---------------
 * เดิมการเขียนยัดค่าลงคอลัมน์ที่ 1..N ตามลำดับใน HEADERS ขณะที่การอ่านจับคู่ด้วยชื่อ
 * ถ้ามีใครสลับคอลัมน์ในชีตสักครั้ง การอ่านจะยังถูก แต่การเขียนจะลงผิดช่องแบบเงียบ ๆ
 * ทุกการเขียนจึงต้องผ่านฟังก์ชันด้านล่างนี้ ซึ่งอิงลำดับจริงของหัวตารางในชีต
 */

var HEADER_CACHE = {}; // ต่อหนึ่งการรันเท่านั้น Apps Script เริ่มใหม่ทุก request อยู่แล้ว

/** ลำดับหัวตารางจริงในชีต พร้อมตรวจว่าคอลัมน์ที่ระบบต้องใช้มีครบ */
function sheetHeaders_(name) {
  if (HEADER_CACHE[name]) return HEADER_CACHE[name];
  var sh = sheet_(name);
  var width = Math.max(sh.getLastColumn(), 1);
  var headers = sh.getRange(1, 1, 1, width).getValues()[0].map(function (h) { return String(h).trim(); });

  var required = HEADERS[name] || [];
  var missing = required.filter(function (h) { return headers.indexOf(h) === -1; });

  if (missing.length) {
    // ชีตเวอร์ชันเก่าที่ยังไม่มีคอลัมน์ใหม่ต่อท้าย: เติมให้เองเลย
    // เพราะผู้ใช้ที่ใช้เฉพาะ Web App ไปสั่งเมนูในชีตไม่ได้ ถ้าไม่เติมให้ระบบจะใช้ไม่ได้ทั้งใบ
    var filled = headers.filter(function (h) { return h !== ''; });
    var isOlderVersion = required.slice(0, filled.length).join('|') === filled.join('|');
    if (isOlderVersion) {
      var add = required.slice(filled.length);
      sh.getRange(1, filled.length + 1, 1, add.length).setValues([add]);
      Logger.log('เติมคอลัมน์ใหม่ให้ชีต %s: %s', name, add.join(', '));
      headers = filled.concat(add);
      delete TABLE_CACHE[name]; // หัวตารางเปลี่ยน ค่าที่อ่านไว้ก่อนหน้าใช้ไม่ได้แล้ว
    } else {
      // หัวตารางผิดรูปแบบจริง ๆ (เช่นมีคนลบคอลัมน์กลางตาราง) อันนี้เดาแทนไม่ได้
      throw new Error('ชีต "' + name + '" ไม่มีคอลัมน์ ' + missing.join(', ') +
                      ' และลำดับหัวตารางไม่ตรงกับที่ระบบรู้จัก ' +
                      'ให้เปิดชีตแล้วสั่งเมนู MOM → ตั้งค่าเริ่มต้น เพื่อตรวจสอบ');
    }
  }

  HEADER_CACHE[name] = headers;
  return headers;
}

/**
 * เขียนหนึ่งแถวโดยระบุค่าเป็น { ชื่อคอลัมน์: ค่า }
 * คอลัมน์ที่ไม่ได้ระบุจะคงค่าเดิมไว้ จึงไม่ไปล้างคอลัมน์ที่คนอื่นเพิ่มเข้ามาเอง
 */
function writeRowByHeader_(name, row, valsByHeader) {
  var sh = sheet_(name);
  var headers = sheetHeaders_(name);
  var width = headers.length;
  var line = row <= sh.getLastRow()
    ? sh.getRange(row, 1, 1, width).getValues()[0]
    : new Array(width).join(',').split(','); // แถวใหม่ = ค่าว่างทั้งแถว

  headers.forEach(function (h, i) {
    if (h && Object.prototype.hasOwnProperty.call(valsByHeader, h)) line[i] = valsByHeader[h];
  });
  sh.getRange(row, 1, 1, width).setValues([line]);
  invalidateTable_(name);
  return row;
}

/** ต่อท้ายหลายแถวรวดเดียว โดยจัดค่าตามลำดับหัวตารางจริงของชีต */
function appendRowsByHeader_(name, list) {
  if (!list || !list.length) return 0;
  var sh = sheet_(name);
  var headers = sheetHeaders_(name);
  var rows = list.map(function (o) {
    return headers.map(function (h) {
      return (h && Object.prototype.hasOwnProperty.call(o, h)) ? o[h] : '';
    });
  });
  var start = sh.getLastRow() + 1;
  sh.getRange(start, 1, rows.length, headers.length).setValues(rows);
  invalidateTable_(name);
  return start;
}

/**
 * ชื่อที่ซ้ำกันในทะเบียน
 * ระบบใช้ "ชื่อ" เป็นตัวระบุตัวตนทั้งในช่องผู้เข้าร่วมและช่องผู้รับผิดชอบ
 * ถ้ามีคนชื่อเหมือนกันสองคน แถวหลังจะทับแถวแรก และงานจะถูกส่งไปหาผิดคนได้
 * จึงต้องดักไว้แล้วบอกให้แก้ชื่อให้ต่างกัน (เช่นเติมแผนกต่อท้าย)
 */
function duplicateNames_() {
  var seen = {};
  var dups = [];
  readTable_(SHEET.PEOPLE).forEach(function (p) {
    var name = String(p.name || '').trim();
    if (!name) return;
    var key = name.toLowerCase();
    if (seen[key]) {
      if (dups.indexOf(name) === -1) dups.push(name);
    } else {
      seen[key] = true;
    }
  });
  return dups;
}

/** ทะเบียนรายชื่อ: ชื่อ -> {email, department} เฉพาะคนที่ active */
/**
 * จัดชีต people ให้อ่านง่าย: เรียงตามแผนก แล้วตามชื่อ (คนไม่ระบุแผนกไว้ท้าย)
 * และเก็บกวาดช่องว่างเกินในชื่อ เช่น "  Somchai  Jaidee " -> "Somchai Jaidee"
 * แถวว่างถูกตัดทิ้ง เขียนกลับเฉพาะเมื่อมีอะไรเปลี่ยนจริง
 * ต้องเรียกภายใน withDocumentLock_ เพราะย้ายแถวทั้งชีต
 */
function tidyPeople_() {
  var sh = sheet_(SHEET.PEOPLE);
  var last = sh.getLastRow(), cols = sh.getLastColumn();
  if (last < 2 || cols < 1) return { changed: false };
  var headers = sh.getRange(1, 1, 1, cols).getValues()[0].map(function (h) { return String(h).trim(); });
  var iName = headers.indexOf('name'), iDept = headers.indexOf('department');
  if (iName < 0) return { changed: false };

  var before = sh.getRange(2, 1, last - 1, cols).getValues();
  var clean = function (v) { return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : v; };
  var rows = before
    .filter(function (r) { return r.some(function (c) { return c !== '' && c !== null; }); })
    .map(function (r) {
      var out = r.slice();
      out[iName] = clean(out[iName]);
      if (iDept > -1) out[iDept] = clean(out[iDept]);
      return out;
    });

  var key = function (s) { return String(s || '').toLowerCase(); };
  rows.sort(function (a, b) {
    var da = iDept > -1 ? key(a[iDept]) : '', db = iDept > -1 ? key(b[iDept]) : '';
    if (!da !== !db) return da ? -1 : 1; // ไม่ระบุแผนกไว้ท้ายสุด
    if (da !== db) return da < db ? -1 : 1;
    var na = key(a[iName]), nb = key(b[iName]);
    return na < nb ? -1 : na > nb ? 1 : 0;
  });

  // ตัดแถวว่างแล้วจำนวนแถวลดลง ต้องเติมแถวว่างท้ายตารางให้ครบเท่าเดิม ไม่งั้นข้อมูลแถวสุดท้ายเดิมค้างอยู่
  while (rows.length < before.length) rows.push(new Array(cols).fill(''));
  if (JSON.stringify(rows) === JSON.stringify(before)) return { changed: false };
  sh.getRange(2, 1, rows.length, cols).setValues(rows);
  invalidateTable_(SHEET.PEOPLE);
  return { changed: true };
}

function peopleMap_() {
  var map = {};
  readTable_(SHEET.PEOPLE).forEach(function (p) {
    var name = String(p.name || '').trim();
    if (!name) return;
    var active = String(p.active === '' ? 'yes' : p.active).toLowerCase();
    map[name] = {
      name: name,
      email: String(p.email || '').trim(),
      department: String(p.department || '').trim(),
      active: active !== 'no' && active !== 'false'
    };
  });
  return map;
}

/**
 * เลือกการประชุมที่จะทำงานด้วย
 * 1) ถ้าเคอร์เซอร์อยู่ในชีต meetings ให้ใช้แถวนั้น
 * 2) ถ้าไม่ใช่ ให้ใช้แถวล่างสุดที่ยังเป็น draft
 * 3) ถ้าไม่มี draft เลย ให้ใช้แถวล่างสุด
 */
function getActiveMeeting_() {
  var rows = readTable_(SHEET.MEETINGS);
  if (!rows.length) throw new Error('ยังไม่มีข้อมูลในชีต "meetings" — สั่งเมนู MOM → เพิ่มการประชุมใหม่ ก่อน');

  var active = ss_().getActiveSheet();
  if (active.getName() === SHEET.MEETINGS) {
    var r = active.getActiveRange() ? active.getActiveRange().getRow() : 0;
    var hit = rows.filter(function (m) { return m._row === r; })[0];
    if (hit) return hit;
  }
  var drafts = rows.filter(function (m) { return String(m.status || '').toLowerCase() !== STATUS.SENT; });
  return drafts.length ? drafts[drafts.length - 1] : rows[rows.length - 1];
}

function getItems_(meetingId) {
  return readTable_(SHEET.ITEMS).filter(function (it) {
    return String(it.meeting_id || '').trim() === String(meetingId).trim();
  });
}

/** เช็คว่าเป็น Date จริงไหม — ใช้ toString แทน instanceof เพราะ instanceof พลาดข้าม context ได้ */
function isDate_(v) {
  return Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v.getTime());
}

function toDate_(v) {
  if (isDate_(v)) return v;
  if (v === '' || v === null || v === undefined) return null;
  var d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

function dayOnly_(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function splitNames_(s) {
  return String(s || '')
    .split(/[,\n]/)
    .map(function (x) { return x.trim(); })
    .filter(function (x) { return x.length > 0; });
}

/** ทุกชื่อที่ปรากฏในประชุมหนึ่ง ใช้ตัดสินว่าชื่อย่อชนกันไหม */
function meetingNames_(meeting, items) {
  return [meeting.chair, meeting.note_taker]
    .concat(splitNames_(meeting.attendees), splitNames_(meeting.absentees),
            (items || []).map(function (it) { return it.owner; }))
    .map(function (n) { return String(n || '').trim(); })
    .filter(String);
}

/**
 * ชื่อสำหรับรูปและข้อความที่ส่งเข้ากลุ่ม: "Somchai Jaidee" -> "Somchai J."
 *  - สั้นเท่ากันทุกคน ประชุมคนเยอะก็ขึ้นชื่อได้ครบกว่า และไม่เปิดเผยนามสกุลเต็มในรูปที่ส่งต่อกัน
 *  - ถ้าย่อแล้วยังชนกับคนอื่นในประชุมเดียวกัน จะเติมตัวอักษรนามสกุลจนต่างกัน
 *    เช่น Somchai Jaidee + Somchai Jantra -> "Somchai Jai." กับ "Somchai Jan."
 *  - มีคำเดียว (ไม่มีนามสกุล) แสดงตามเดิม
 *  - ชื่อไทยใช้กติกาเดียวกัน แต่ข้ามสระหน้า (เ แ โ ใ ไ) เพราะไม่ใช่อักษรย่อ: "สมชาย ใจดี" -> "สมชาย จ."
 * คืนฟังก์ชันแปลงชื่อ เพื่อคำนวณการชนครั้งเดียวต่อประชุม
 */
function displayNamer_(names) {
  var split = function (full) {
    var parts = String(full || '').trim().split(/\s+/).filter(String);
    if (parts.length < 2) return null;
    return { first: parts[0], last: parts[parts.length - 1].replace(/^[เแโใไ]+/, '') };
  };
  var people = {};
  (names || []).forEach(function (n) {
    var p = split(n);
    if (p && p.last) people[String(n).trim().toLowerCase()] = p;
  });
  var keys = Object.keys(people);

  return function (full) {
    var name = String(full || '').trim();
    var me = split(name);
    if (!me || !me.last) return name;
    var myKey = name.toLowerCase();
    for (var k = 1; k <= me.last.length; k++) {
      var tag = (me.first + ' ' + me.last.slice(0, k)).toLowerCase();
      var clash = keys.some(function (key) {
        var o = people[key];
        return key !== myKey && (o.first + ' ' + o.last.slice(0, k)).toLowerCase() === tag;
      });
      if (!clash) return me.first + ' ' + me.last.slice(0, k) + (k < me.last.length ? '.' : '');
    }
    return name; // ชื่อ-นามสกุลเหมือนกันทุกตัวอักษร ย่อยังไงก็แยกไม่ได้
  };
}

/**
 * เจ้าภาพต้องเป็นคนเดียว — ดักคำที่บอกว่าใส่มาหลายคน
 * หมายเหตุ: ห้ามใช้ \b กับคำไทย เพราะ \b อิงขอบเขตของ [A-Za-z0-9_] ทำให้ไม่แมตช์ "และ"/"กับ" เลย
 */
function looksLikeMultipleOwners_(owner) {
  return /[,/&+]|และ|กับ/.test(String(owner));
}

/**
 * ตรวจข้อมูลทั้งชุด
 * errors  = ห้ามส่ง ต้องแก้ก่อน
 * warnings = ส่งได้ แต่ต้องให้คนเห็นก่อนกดยืนยัน
 */
function validateMeeting_(meeting, items) {
  var errors = [];
  var warnings = [];
  var people = peopleMap_();
  var minTask = cfgInt_('MIN_TASK_LENGTH');

  var required = { title: 'ชื่อการประชุม', date: 'วันที่', note_taker: 'ผู้จดบันทึก' };
  Object.keys(required).forEach(function (k) {
    if (String(meeting[k] || '').trim() === '') {
      errors.push('meetings แถว ' + meeting._row + ': ยังไม่ได้กรอก ' + required[k] + ' (' + k + ')');
    }
  });

  var mDate = toDate_(meeting.date);
  if (!mDate) {
    errors.push('meetings แถว ' + meeting._row + ': วันที่ประชุมไม่ถูกต้อง ต้องเป็นวันที่จริง ไม่ใช่ข้อความ');
  }

  var attendees = splitNames_(meeting.attendees);
  if (!attendees.length) {
    errors.push('meetings แถว ' + meeting._row + ': ยังไม่ได้กรอกผู้เข้าร่วม (attendees)');
  }
  attendees.forEach(function (n) {
    if (!people[n]) {
      warnings.push('ผู้เข้าร่วม "' + n + '" ไม่มีในชีต people');
    }
  });

  if (!items.length) {
    warnings.push('การประชุมนี้ยังไม่มี action item เลย');
  }

  items.forEach(function (it) {
    var where = 'action_items แถว ' + it._row + ': ';
    var task = String(it.task || '').trim();
    var owner = String(it.owner || '').trim();
    var due = toDate_(it.due_date);

    // บังคับแค่ว่าต้องมีข้อความ ส่วนจะสั้นยาวแค่ไหนเป็นสิทธิ์ของคนจด
    // ถ้าทีมไหนอยากให้เตือนเวลาเขียนสั้นเกิน ตั้ง MIN_TASK_LENGTH เป็นตัวเลขที่ต้องการ (0 = ปิด)
    if (!task) {
      errors.push(where + 'ยังไม่ได้เขียนว่าต้องทำอะไร (task)');
    } else if (minTask > 0 && task.length < minTask) {
      warnings.push(where + 'ชื่องานสั้นมาก (' + task.length + ' ตัวอักษร) คนอ่านสรุปทีหลังอาจไม่เข้าใจ');
    }
    if (!owner) {
      errors.push(where + 'ยังไม่ได้ระบุผู้รับผิดชอบ (owner)');
    } else {
      if (looksLikeMultipleOwners_(owner)) {
        errors.push(where + 'owner "' + owner + '" มีหลายคน ให้แตกเป็นหลายแถว แถวละ 1 คน');
      } else if (!people[owner]) {
        warnings.push(where + 'owner "' + owner + '" ไม่มีในชีต people');
      }
    }
    if (!due) {
      errors.push(where + 'ยังไม่ได้ระบุกำหนดเสร็จ (due_date) หรือรูปแบบวันที่ไม่ถูกต้อง');
    } else if (mDate && dayOnly_(due) < dayOnly_(mDate)) {
      errors.push(where + 'กำหนดเสร็จ (' + fmtDate_(due) + ') ย้อนหลังกว่าวันประชุม (' + fmtDate_(mDate) + ')');
    }

    var st = String(it.status || '').trim();
    if (st && ITEM_STATUS.indexOf(st) === -1) {
      warnings.push(where + 'สถานะ "' + st + '" ไม่อยู่ในรายการที่กำหนด (' + ITEM_STATUS.join(', ') + ')');
    }
  });

  return { errors: errors, warnings: warnings };
}

/** รายชื่อผู้รับอีเมลรวม = ผู้เข้าร่วม + ผู้ที่ระบุใน absentees ที่มีอีเมล + CC จาก config */
function recipientsOf_(meeting) {
  var people = peopleMap_();
  var emails = [];
  splitNames_(meeting.attendees).concat(splitNames_(meeting.absentees)).forEach(function (n) {
    var p = people[n];
    if (p && p.email && emails.indexOf(p.email) === -1) emails.push(p.email);
  });
  var cc = String(cfg_('CC_EMAILS') || '')
    .split(',')
    .map(function (x) { return x.trim(); })
    .filter(function (x) { return x.length > 0; });
  return { to: emails, cc: cc };
}
