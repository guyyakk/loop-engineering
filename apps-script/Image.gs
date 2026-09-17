/**
 * Image.gs — สร้างรูปสรุปการประชุมฉบับเต็ม สำหรับวางในกลุ่ม LINE และใช้อ้างอิงมติภายหลัง
 *
 * Apps Script วาดรูปเองไม่ได้ จึงต้องอ้อมผ่าน Google Slides:
 *   สร้างสไลด์ชั่วคราว → ส่งคำสั่งวาดทั้งหมดในคำขอเดียว → export เป็น PNG → เก็บลง Drive → ลบสไลด์
 *
 * ต้องเปิด Advanced Google Service ชื่อ "Slides" ก่อนใช้ (ดู apps-script/README.md)
 *
 * ทำไมไม่ใช้ SlidesApp: การวาดกล่องข้อความหนึ่งกล่องด้วย SlidesApp ต้องเรียกบริการ 6–10 ครั้ง
 * รูปหนึ่งรูปมีกว่า 60 กล่อง จึงกลายเป็นหลายร้อยรอบและกินเวลาส่วนใหญ่ของการปิดประชุม
 * batchUpdate ส่งคำสั่งทั้งหมดไปครั้งเดียว และเป็น atomic — ถ้าพังก็ไม่เหลือสไลด์วาดค้างครึ่ง ๆ
 */

/**
 * ความกว้างของผืนผ้าใบ (จุด) — ความสูงคำนวณจากเนื้อหาแต่ละครั้ง
 * Slides export รูปที่ความกว้าง 1600px เสมอ ดังนั้นความกว้างคือสิ่งที่กำหนดว่า
 * ตัวหนังสือจะใหญ่แค่ไหนในไฟล์จริง (12.5pt บนผืนผ้าใบ 480pt ≈ 42px ในรูป)
 */
var CANVAS_W = 480;
var CANVAS_MAX_H = 2400; // กันกรณีประชุมยาวผิดปกติจนได้รูปสูงเกินจะเปิดดูไหว
var EMU_PER_PT = 12700;

/**
 * ลองใหม่เมื่อ API ภายนอกสะดุด
 * Slides API และการดาวน์โหลดไฟล์ล้มชั่วคราวได้เป็นปกติ ถ้าไม่ลองซ้ำ ผู้ใช้จะไม่ได้รูป
 * ทั้งที่รอแป๊บเดียวก็ผ่าน — หน่วงเพิ่มขึ้นทุกครั้งเพื่อไม่ไปกระหน่ำซ้ำตอนระบบปลายทางแย่อยู่
 * ใช้เฉพาะคำสั่งที่เรียกซ้ำได้ปลอดภัย (อ่าน/สร้างใหม่) ห้ามใช้กับ batchUpdate ที่อาจสำเร็จไปแล้ว
 */
function retry_(label, fn) {
  var lastError;
  for (var i = 1; i <= 3; i++) {
    try {
      return fn();
    } catch (e) {
      lastError = e;
      Logger.log('%s ล้มเหลวครั้งที่ %s: %s', label, i, e.message);
      if (i < 3) Utilities.sleep(700 * i);
    }
  }
  throw new Error(label + ' ไม่สำเร็จหลังลอง 3 ครั้ง: ' + String(lastError && lastError.message || lastError));
}

function buildMeetingImage_(meeting, items) {
  var model = imageModel_(meeting, items);
  // ขอผืนผ้าใบสูงตามเนื้อหา ถ้า Slides ไม่ยอมกำหนดขนาด จะได้ 16:9 ซึ่งเลย์เอาต์มีโหมดรองรับอยู่แล้ว
  var wantH = Math.min(Math.max(layout_(model, CANVAS_W, 9999, 1).height, 420), CANVAS_MAX_H);
  var pres = retry_('สร้างสไลด์ชั่วคราว', function () {
    var title = 'MOM-temp-' + Date.now();
    try {
      return Slides.Presentations.create({
        title: title,
        pageSize: { width: { magnitude: CANVAS_W, unit: 'PT' }, height: { magnitude: wantH, unit: 'PT' } }
      });
    } catch (e) {
      // บางครั้ง API ไม่รับขนาดที่กำหนดเอง ใช้ขนาดมาตรฐานแทนได้ เลย์เอาต์รองรับ 16:9 อยู่แล้ว
      return Slides.Presentations.create({ title: title });
    }
  });
  var presId = pres.presentationId;

  try {
    var cv = canvasFor_(pres);
    drawSlide_(cv, model, toPt_(pres.pageSize.width), toPt_(pres.pageSize.height));
    Slides.Presentations.batchUpdate({ requests: cv.reqs }, presId);

    var thumb = retry_('แปลงสไลด์เป็นรูป', function () {
      return Slides.Presentations.Pages.getThumbnail(presId, cv.pageId, {
        'thumbnailProperties.mimeType': 'PNG',
        'thumbnailProperties.thumbnailSize': 'LARGE'
      });
    });

    // ชื่อไฟล์มีเวลาต่อท้าย และไม่ลบฉบับก่อน — ถ้าแก้แล้วออกรูปใหม่ ฉบับเดิมต้องยังเปิดดูได้
    var fileName = String(meeting.meeting_id || 'MOM') + '_' +
                   Utilities.formatDate(new Date(), tz_(), 'yyyyMMdd-HHmm') + '.png';
    var blob = retry_('ดาวน์โหลดรูป', function () {
      return UrlFetchApp.fetch(thumb.contentUrl).getBlob();
    }).setName(fileName);

    var file = imageFolder_().createFile(blob);
    return {
      url: file.getUrl(),
      name: fileName,
      // ส่งตัวรูปกลับไปแสดงในหน้าเว็บทันที ลิงก์ของ Drive เป็นหน้าเว็บ เอาไปใส่ <img src> ตรง ๆ ไม่ได้
      base64: Utilities.base64Encode(blob.getBytes())
    };
  } finally {
    // เก็บกวาดสไลด์ชั่วคราวทั้งตอนสำเร็จและตอนพัง — ลบไม่ได้ก็ไม่ควรทำให้รูปที่ได้แล้วสูญไป
    try {
      DriveApp.getFileById(presId).setTrashed(true);
    } catch (e) {
      Logger.log('ลบสไลด์ชั่วคราวไม่สำเร็จ (%s): %s', presId, e.message);
    }
  }
}

function toPt_(dim) {
  if (!dim) return 0;
  return dim.unit === 'PT' ? dim.magnitude : (dim.magnitude || 0) / EMU_PER_PT;
}

/**
 * เตรียม "ผืนผ้าใบ" ที่เก็บคำสั่งวาดไว้ส่งทีเดียว
 * สไลด์ใหม่จาก API มักมีกล่อง placeholder ติดมา ต้องลบก่อน ไม่งั้นจะโผล่เป็นกรอบว่างในรูป
 */
function canvasFor_(pres) {
  var slide = (pres.slides || [])[0];
  var cv = { pageId: slide ? slide.objectId : 'mom_page', reqs: [], n: 0 };
  if (!slide) {
    cv.reqs.push({ createSlide: { objectId: cv.pageId, slideLayoutReference: { predefinedLayout: 'BLANK' } } });
  } else {
    (slide.pageElements || []).forEach(function (el) {
      cv.reqs.push({ deleteObject: { objectId: el.objectId } });
    });
  }
  cv.reqs.push({
    updatePageProperties: {
      objectId: cv.pageId,
      pageProperties: { pageBackgroundFill: { solidFill: { color: { rgbColor: rgb_(C.white) } } } },
      fields: 'pageBackgroundFill.solidFill.color'
    }
  });
  return cv;
}

/** โฟลเดอร์เก็บรูป: ใช้ค่าใน config ถ้ามี ถ้าไม่มีก็สร้าง "MOM images" แล้วจำ id ไว้ */
function imageFolder_() {
  var id = String(cfg_('IMAGE_FOLDER_ID') || '').trim();
  if (id) return DriveApp.getFolderById(id);
  var it = DriveApp.getFoldersByName('MOM images');
  var folder = it.hasNext() ? it.next() : DriveApp.createFolder('MOM images');
  setCfg_('IMAGE_FOLDER_ID', folder.getId());
  return folder;
}

/* ============================================================ เนื้อหาที่จะใส่ในรูป */

/**
 * รวบข้อมูลประชุมเป็นโครงเดียวที่ตัววาดรูปใช้ต่อได้เลย
 * แยกจากการวาด เพื่อให้เทสต์ตรวจได้ว่า "ข้อมูลครบไหม" โดยไม่ต้องมี Slides
 */
function imageModel_(meeting, items) {
  var sorted = sortItems_(items);
  // ในรูปทุกชื่อแสดงเป็น "ชื่อ + อักษรแรกของนามสกุล." (ชื่อเต็มอยู่ในชีต)
  var show = displayNamer_(meetingNames_(meeting, sorted));
  return {
    title: String(meeting.title || 'สรุปการประชุม').trim(),
    date: fmtDate_(meeting.date),
    time: [fmtTime_(meeting.start_time), fmtTime_(meeting.end_time)].filter(String).join('–'),
    location: String(meeting.location || '').trim(),
    chair: show(meeting.chair) || '-',
    note_taker: show(meeting.note_taker) || '-',
    attendees: splitNames_(meeting.attendees).map(show),
    absentees: splitNames_(meeting.absentees).map(show),
    agenda: splitLines_(meeting.agenda),
    decisions: splitLines_(meeting.decisions),
    issues: splitLines_(meeting.open_issues),
    next_meeting: toDate_(meeting.next_meeting_at) ? fmtDateTime_(meeting.next_meeting_at) : '',
    meeting_id: String(meeting.meeting_id || '').trim(),
    closed_at: toDate_(meeting.sent_at) ? fmtDateTime_(meeting.sent_at) : '',
    // เวลาออกรูปฉบับนี้ — ถ้าต่างจากเวลาปิดประชุม แปลว่าเป็นฉบับที่แก้ภายหลัง
    revised_at: revisedAt_(meeting.sent_at, new Date()),
    items: sorted.map(function (it) {
      return {
        task: String(it.task || '').trim(),
        owner: show(it.owner) || '-',
        due: fmtDate_(it.due_date),
        priority: String(it.priority || PRIORITY[1]),
        need: String(it.note || '').trim()
      };
    })
  };
}

/**
 * บรรทัดรายชื่อในรูป — ไม่ย่อตัวหนังสือ ถ้าชื่อ (แบบย่อแล้ว) ยาวเกินงบบรรทัด
 * จะแสดงเท่าที่ลง + "และอีก N คน" ส่วนนี้จึงไม่มีวันเบียดตารางงาน ซึ่งสำคัญที่สุดของรูป
 */
var ATTENDEE_MAX_LINES = 4;

function nameBlock_(names, size, w, maxLines) {
  if (!names.length) return { text: '-', level: 'all' };
  var fits = function (t) { return lineCount_(t, size, w) <= maxLines; };
  var all = names.join(' · ');
  if (fits(all)) return { text: all, level: 'all' };
  for (var k = names.length - 1; k >= 1; k--) {
    var t = names.slice(0, k).join(' · ') + ' และอีก ' + (names.length - k) + ' คน';
    if (fits(t)) return { text: t, level: 'cut', shown: k };
  }
  return { text: names[0] + ' และอีก ' + (names.length - 1) + ' คน', level: 'cut', shown: 1 };
}

/** คืนเวลาออกรูปถ้าห่างจากเวลาปิดประชุมเกิน 5 นาที (ถือว่าเป็นฉบับแก้ไข) ไม่งั้นคืนค่าว่าง */
function revisedAt_(closedAt, now) {
  var c = toDate_(closedAt);
  if (!c || now.getTime() - c.getTime() < 5 * 60 * 1000) return '';
  return fmtDateTime_(now);
}

/* ================================================================ วาดรูปลงสไลด์ */

var C = {
  blue: '#1971c2', navy: '#14213d', ink: '#212529', gray: '#495057',
  mute: '#868e96', line: '#e9ecef', tint: '#f4f9ff', band: '#f1f3f5',
  red: '#c92a2a', white: '#ffffff'
};

/** ประมาณจำนวนบรรทัดหลังตัดคำ — วัดข้อความจริงในสไลด์ไม่ได้ จึงประมาณจากจำนวนอักษร */
function lineCount_(text, fontSize, widthPt) {
  var perLine = Math.max(8, Math.floor(widthPt / (fontSize * 0.5)));
  return Math.max(1, Math.ceil(String(text || '').length / perLine));
}

function subLine_(m) {
  var bits = [];
  if (m.date) bits.push('วันที่ ' + m.date);
  if (m.time) bits.push('เวลา ' + m.time);
  if (m.location) bits.push('สถานที่ ' + m.location);
  return bits.join('   ·   ');
}

/**
 * คำนวณตำแหน่งของทุกชิ้นก่อนวาด
 *
 * มีสองโหมดเพราะขนาดผืนผ้าใบที่ได้จริงไม่แน่นอน:
 *  - tall  : ผืนผ้าใบสูง (ถ้า Slides ยอมให้กำหนดขนาด) เรียงลงมาคอลัมน์เดียว
 *  - wide  : ผืนผ้าใบ 16:9 ตามค่าเริ่มต้นของ Slides แบ่งซ้าย/ขวา
 *            เพื่อไม่ให้บรรทัดยาวข้ามจอและได้ใช้ตัวหนังสือใหญ่ขึ้น
 */
function layout_(m, W, H, scale) {
  var s = scale || 1;
  var mode = (H && H / W >= 1.2) ? 'tall' : 'wide';
  var M = (mode === 'tall' ? 28 : 26) * s;
  var f = {
    title: (mode === 'tall' ? 22 : 21) * s,
    sub: (mode === 'tall' ? 12.5 : 11.5) * s,
    roleK: 9 * s,
    roleV: (mode === 'tall' ? 13 : 12) * s,
    head: (mode === 'tall' ? 12 : 11.5) * s,
    body: (mode === 'tall' ? 12.5 : 11.5) * s,
    th: 9.5 * s,
    td: (mode === 'tall' ? 12.5 : 12) * s,
    need: (mode === 'tall' ? 10 : 9.5) * s,
    foot: 9.5 * s
  };
  var plan = { mode: mode, W: W, M: M, inner: W - M * 2, f: f, s: s, parts: [] };
  var y = 0;

  var barH = 9 * s;
  plan.parts.push({ t: 'bar', y: 0, h: barH });
  y += barH + 12 * s;

  var titleH = lineCount_(m.title, f.title, plan.inner) * f.title * 1.3;
  plan.parts.push({ t: 'title', y: y, h: titleH, x: M, w: plan.inner });
  y += titleH + 4 * s;

  var sub = subLine_(m);
  var subH = lineCount_(sub, f.sub, plan.inner) * f.sub * 1.5;
  plan.parts.push({ t: 'text', y: y, h: subH, x: M, w: plan.inner, text: sub, size: f.sub, color: C.gray });
  y += subH + 10 * s;

  var rolesH = 36 * s;
  plan.parts.push({ t: 'roles', y: y, h: rolesH });
  y += rolesH + 12 * s;

  var headerBottom = y;
  var footH = 26 * s;

  if (mode === 'tall') {
    y = infoSections_(plan, m, y, M, plan.inner);
    y = taskSection_(plan, m, y + 6 * s, M, plan.inner);
    y += 14 * s;
    plan.parts.push({ t: 'foot', y: y, h: footH });
    plan.height = y + footH;
    return plan;
  }

  // wide: ซ้าย = บริบทของการประชุม, ขวา = ตารางงาน ซึ่งเป็นส่วนที่ต้องอ่านง่ายที่สุด
  var gap = 22 * s;
  var leftW = Math.round((plan.inner - gap) * 0.42);
  var rightW = plan.inner - gap - leftW;
  var leftEnd = infoSections_(plan, m, headerBottom, M, leftW);
  var rightEnd = taskSection_(plan, m, headerBottom, M + leftW + gap, rightW);

  plan.parts.push({ t: 'vline', y: headerBottom, h: Math.max(leftEnd, rightEnd) - headerBottom,
                    x: M + leftW + gap / 2, w: 1 });

  var bottom = Math.max(leftEnd, rightEnd) + 12 * s;
  plan.parts.push({ t: 'foot', y: Math.max(bottom, H - footH), h: footH });
  plan.height = Math.max(bottom + footH, H || 0);
  return plan;
}

/** ผู้เข้าร่วม / วาระ / มติ / ประเด็นค้าง */
function infoSections_(plan, m, y, x, w) {
  var att = nameBlock_(m.attendees, plan.f.body, w, ATTENDEE_MAX_LINES);
  plan.attendeeLevel = att.level;
  var lines = [att.text];
  if (m.absentees.length) {
    lines.push(nameBlock_(m.absentees, plan.f.body, w - plan.f.body * 5, 2).text
               .replace(/^/, 'ไม่เข้าร่วม: '));
  }
  y = section_(plan, y, x, w, 'ผู้เข้าร่วมประชุม (' + m.attendees.length + ' คน)', lines);
  if (m.agenda.length) {
    y = section_(plan, y, x, w, 'วาระการประชุม',
                 m.agenda.map(function (a, i) { return (i + 1) + '. ' + a; }));
  }
  if (m.decisions.length) {
    y = section_(plan, y, x, w, 'มติที่ประชุม', m.decisions.map(function (d) { return '• ' + d; }));
  }
  if (m.issues.length) {
    y = section_(plan, y, x, w, 'ประเด็นค้าง / ความเสี่ยง',
                 m.issues.map(function (o) { return '• ' + o; }));
  }
  return y;
}

/** ตารางสิ่งที่ต้องทำ */
function taskSection_(plan, m, y, x, w) {
  var f = plan.f, s = plan.s;
  y = heading_(plan, y, x, w, 'สิ่งที่ต้องทำ (' + m.items.length + ' รายการ)');

  var col = { n: 22 * s, who: Math.min(96 * s, w * 0.22), due: Math.min(92 * s, w * 0.22) };
  col.task = w - col.n - col.who - col.due;

  var thH = 22 * s;
  plan.parts.push({ t: 'thead', y: y, h: thH, x: x, w: w, col: col });
  y += thH;

  if (!m.items.length) {
    plan.parts.push({ t: 'text', y: y + 6 * s, h: f.td * 1.6, x: x + 6 * s, w: w - 12 * s,
                      text: 'ไม่มีงานที่ต้องติดตามจากการประชุมนี้', size: f.td, color: C.mute });
    return y + f.td * 2.2;
  }

  m.items.forEach(function (it, i) {
    var taskW = col.task - 12 * s;
    var h = lineCount_(it.task, f.td, taskW) * f.td * 1.4 + 12 * s;
    if (it.need) h += lineCount_('ต้องใช้: ' + it.need, f.need, taskW) * f.need * 1.35 + 3 * s;
    plan.parts.push({ t: 'row', y: y, h: h, x: x, w: w, col: col, i: i, item: it });
    y += h;
  });
  if (m.more_items) {
    var moreH = f.need * 1.6;
    plan.parts.push({ t: 'text', y: y + 3 * s, h: moreH, x: x + 6 * s, w: w - 12 * s, size: f.need, color: C.red,
                      text: 'และอีก ' + m.more_items + ' รายการที่ไม่พอพื้นที่ — ดูครบในชีต' });
    y += moreH + 6 * s;
  }
  return y;
}

/** หัวข้อพร้อมเส้นคั่นใต้ข้อความ (เส้นต้องอยู่ใต้ตัวอักษรจริง ไม่ใช่ขีดทับ) */
function heading_(plan, y, x, w, text) {
  var f = plan.f, s = plan.s;
  y += 12 * s;
  var h = f.head * 1.9;
  plan.parts.push({ t: 'head', y: y, h: h, x: x, w: w, text: text });
  return y + h + 6 * s;
}

function section_(plan, y, x, w, heading, lines) {
  var f = plan.f, s = plan.s;
  y = heading_(plan, y, x, w, heading);
  lines.forEach(function (text) {
    var h = lineCount_(text, f.body, w) * f.body * 1.5;
    plan.parts.push({ t: 'text', y: y, h: h, x: x, w: w, text: text, size: f.body, color: C.ink });
    y += h + 3 * s;
  });
  return y;
}

/* ------------------------------------------------------------------- วาดตามแผน */

function drawPlan_(cv, m, plan) {
  var W = plan.W, M = plan.M, f = plan.f, s = plan.s;

  plan.parts.forEach(function (p) {
    if (p.t === 'bar') {
      rect_(cv, 0, p.y, W, p.h, C.blue);

    } else if (p.t === 'title') {
      text_(cv, m.title, p.x, p.y, p.w, p.h, f.title, true, C.navy);

    } else if (p.t === 'text') {
      text_(cv, p.text, p.x, p.y, p.w, p.h, p.size, false, p.color);

    } else if (p.t === 'vline') {
      rect_(cv, p.x, p.y, 1, p.h, C.line);

    } else if (p.t === 'roles') {
      rect_(cv, 0, p.y - 6 * s, W, 1, C.line);
      rect_(cv, 0, p.y + p.h, W, 1, C.line);
      var roles = [['ประธาน', m.chair], ['ผู้จดบันทึก', m.note_taker],
                   ['ผู้เข้าร่วม', m.attendees.length + ' คน']];
      var cw = plan.inner / 3;
      roles.forEach(function (r, i) {
        var x = M + cw * i;
        text_(cv, r[0], x, p.y + 2 * s, cw - 10 * s, f.roleK * 1.6, f.roleK, false, C.mute);
        text_(cv, r[1], x, p.y + 2 * s + f.roleK * 1.5, cw - 10 * s, f.roleV * 1.7, f.roleV, true, C.ink);
        if (i > 0) rect_(cv, x - 10 * s, p.y + 2 * s, 1, p.h - 6 * s, C.line);
      });

    } else if (p.t === 'head') {
      // เส้นคั่นวางไว้ที่ขอบล่างของกล่อง จึงไม่ทับตัวอักษรที่อยู่ด้านบนของกล่อง
      text_(cv, p.text, p.x, p.y, p.w, f.head * 1.5, f.head, true, C.blue);
      rect_(cv, p.x, p.y + p.h - 1.5 * s, p.w, 1.5 * s, '#d0e6fb');

    } else if (p.t === 'thead') {
      var col = p.col;
      rect_(cv, p.x, p.y, p.w, p.h, C.blue);
      var hx = p.x;
      [['#', col.n], ['ทำอะไร', col.task], ['ใคร', col.who], ['ครบกำหนด', col.due]]
        .forEach(function (c) {
          text_(cv, c[0], hx + 5 * s, p.y + 3 * s, c[1] - 7 * s, p.h - 4 * s, f.th, true, C.white);
          hx += c[1];
        });

    } else if (p.t === 'row') {
      var it = p.item, cl = p.col;
      if (p.i % 2 === 1) rect_(cv, p.x, p.y, p.w, p.h, C.tint);
      rect_(cv, p.x, p.y + p.h - 1, p.w, 1, C.line);

      var x = p.x;
      text_(cv, String(p.i + 1), x + 5 * s, p.y + 6 * s, cl.n - 6 * s, f.td * 1.5, f.th, false, C.mute);
      x += cl.n;

      var taskH = lineCount_(it.task, f.td, cl.task - 12 * s) * f.td * 1.4;
      text_(cv, it.task, x + 5 * s, p.y + 5 * s, cl.task - 12 * s, taskH, f.td, true, C.ink);
      if (it.need) {
        text_(cv, 'ต้องใช้: ' + it.need, x + 5 * s, p.y + 5 * s + taskH,
              cl.task - 12 * s, p.h - taskH - 8 * s, f.need, false, C.gray);
      }
      x += cl.task;

      text_(cv, it.owner, x + 5 * s, p.y + 5 * s, cl.who - 7 * s, f.td * 1.7, f.td, true, C.ink);
      x += cl.who;
      text_(cv, it.due, x + 5 * s, p.y + 5 * s, cl.due - 7 * s, f.td * 1.7, f.td, true, C.red);

    } else if (p.t === 'foot') {
      rect_(cv, 0, p.y, W, p.h, C.band);
      var left = m.next_meeting ? 'ประชุมครั้งถัดไป  ' + m.next_meeting : '';
      text_(cv, left, M, p.y + 6 * s, plan.inner * 0.45, p.h, f.foot, true, C.navy);
      var stamp = [m.meeting_id];
      if (m.closed_at) stamp.push('ปิดประชุม ' + m.closed_at);
      if (m.revised_at) stamp.push('ฉบับแก้ไข ' + m.revised_at);
      text_(cv, stamp.join('  ·  '), M + plan.inner * 0.45, p.y + 6 * s, plan.inner * 0.55, p.h,
            f.foot, false, C.gray, 'END');
    }
  });
}

/* ------------------------------------------------ คำสั่งวาดพื้นฐาน (Slides API) */

function rgb_(hex) {
  var h = String(hex).replace('#', '');
  return {
    red: parseInt(h.slice(0, 2), 16) / 255,
    green: parseInt(h.slice(2, 4), 16) / 255,
    blue: parseInt(h.slice(4, 6), 16) / 255
  };
}

function shape_(cv, type, l, t, w, h) {
  var id = 'mom_' + (++cv.n);
  cv.reqs.push({
    createShape: {
      objectId: id,
      shapeType: type,
      elementProperties: {
        pageObjectId: cv.pageId,
        size: { width: { magnitude: w, unit: 'PT' }, height: { magnitude: h, unit: 'PT' } },
        transform: { scaleX: 1, scaleY: 1, translateX: l, translateY: t, unit: 'PT' }
      }
    }
  });
  return id;
}

function rect_(cv, l, t, w, h, color) {
  var id = shape_(cv, 'RECTANGLE', l, t, Math.max(w, 1), Math.max(h, 1));
  cv.reqs.push({
    updateShapeProperties: {
      objectId: id,
      shapeProperties: {
        shapeBackgroundFill: { solidFill: { color: { rgbColor: rgb_(color) } } },
        outline: { propertyState: 'NOT_RENDERED' }
      },
      fields: 'shapeBackgroundFill.solidFill.color,outline.propertyState'
    }
  });
}

/** กล่องข้อความ — align: 'START' | 'CENTER' | 'END' · ข้อความว่างไม่ต้องวาด */
function text_(cv, str, l, t, w, h, size, bold, color, align) {
  var s = String(str === undefined || str === null ? '' : str);
  if (!s.trim()) return;
  var id = shape_(cv, 'TEXT_BOX', l, t, Math.max(w, 10), Math.max(h, size * 1.3));
  cv.reqs.push(
    { insertText: { objectId: id, text: s, insertionIndex: 0 } },
    {
      updateTextStyle: {
        objectId: id,
        textRange: { type: 'ALL' },
        style: {
          fontFamily: 'Sarabun',
          fontSize: { magnitude: size, unit: 'PT' },
          bold: !!bold,
          foregroundColor: { opaqueColor: { rgbColor: rgb_(color) } }
        },
        fields: 'fontFamily,fontSize,bold,foregroundColor'
      }
    },
    {
      updateParagraphStyle: {
        objectId: id,
        textRange: { type: 'ALL' },
        style: {
          lineSpacing: 100,
          spaceAbove: { magnitude: 0, unit: 'PT' },
          spaceBelow: { magnitude: 0, unit: 'PT' },
          alignment: align || 'START'
        },
        fields: 'lineSpacing,spaceAbove,spaceBelow,alignment'
      }
    });
}

/**
 * วางเลย์เอาต์ให้พอดีผืนผ้าใบที่ได้จริง แล้วแปลงเป็นคำสั่งวาดใน cv
 * ถ้าเนื้อหาสูงเกินหน้า จะย่อสเกลก่อน แล้วค่อยตัดจำนวนงานเป็นทางเลือกสุดท้าย
 */
function drawSlide_(cv, model, W, H) {
  var plan = layout_(model, W, H, 1);

  if (plan.height > H) {
    var scale = Math.max(0.6, H / plan.height);
    plan = layout_(model, W, H, scale);
    // ตัดงานท้ายตารางออกทีละรายการ แต่รับเฉพาะเมื่อความสูงลดลงจริง
    // ถ้าที่ล้นมาจากคอลัมน์ซ้าย การตัดงานไม่ช่วยอะไรและเสียข้อมูลเปล่า ๆ
    var full = model.items;
    for (var keep = full.length - 1; keep >= 1 && plan.height > H; keep--) {
      var trimmed = Object.assign({}, model, { items: full.slice(0, keep), more_items: full.length - keep });
      var tryPlan = layout_(trimmed, W, H, scale);
      if (tryPlan.height < plan.height - 0.5) { model = trimmed; plan = tryPlan; }
    }
  }

  drawPlan_(cv, model, plan);
  return plan;
}
