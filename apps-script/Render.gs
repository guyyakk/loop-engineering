/**
 * Render.gs — จัดรูปแบบวันเวลา และข้อความสรุปสำหรับก๊อปวางใน LINE
 */

var TH_MONTH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
                'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

function fmtDate_(v) {
  var d = toDate_(v);
  if (!d) return '';
  var year = d.getFullYear() + (cfgBool_('USE_BUDDHIST_YEAR') ? 543 : 0);
  return d.getDate() + ' ' + TH_MONTH[d.getMonth()] + ' ' + year;
}

function fmtDateTime_(v) {
  var d = toDate_(v);
  if (!d) return '';
  return fmtDate_(d) + ' ' + Utilities.formatDate(d, tz_(), 'HH:mm');
}

/** ช่องเวลาในชีตเก็บเป็น Date หรือข้อความก็ได้ */
function fmtTime_(v) {
  if (isDate_(v)) return Utilities.formatDate(v, tz_(), 'HH:mm');
  return String(v || '').trim();
}

function sortItems_(items) {
  return items.slice().sort(function (a, b) {
    var da = toDate_(a.due_date), db = toDate_(b.due_date);
    if (da && db && da.getTime() !== db.getTime()) return da - db;
    if (da && !db) return -1;
    if (!da && db) return 1;
    var pa = PRIORITY.indexOf(String(a.priority || 'Medium'));
    var pb = PRIORITY.indexOf(String(b.priority || 'Medium'));
    return (pa < 0 ? 1 : pa) - (pb < 0 ? 1 : pb);
  });
}

function meetingHeadline_(meeting) {
  var parts = [fmtDate_(meeting.date)];
  var t = [fmtTime_(meeting.start_time), fmtTime_(meeting.end_time)].filter(String).join('–');
  if (t) parts.push(t);
  if (String(meeting.location || '').trim()) parts.push(String(meeting.location).trim());
  return parts.join(' · ');
}

function splitLines_(s) {
  return String(s || '')
    .split(/\n/)
    .map(function (x) { return x.trim(); })
    .filter(function (x) { return x.length > 0; });
}

/* ------------------------------------------- ข้อความสั้นสำหรับก๊อปวางใน LINE */

function buildLineText_(meeting, items) {
  var sorted = sortItems_(items);
  var show = displayNamer_(meetingNames_(meeting, sorted)); // ข้อความนี้ส่งเข้ากลุ่มเหมือนรูป จึงย่อชื่อแบบเดียวกัน
  var lines = [];
  lines.push('📋 สรุปประชุม: ' + String(meeting.title || '').trim());
  lines.push('🗓 ' + meetingHeadline_(meeting));

  var attendees = splitNames_(meeting.attendees).map(show);
  if (attendees.length) {
    lines.push('👥 ผู้เข้าร่วม (' + attendees.length + '): ' + attendees.join(', '));
  }
  lines.push('');

  var agenda = splitLines_(meeting.agenda);
  if (agenda.length) {
    lines.push('📑 วาระ');
    agenda.forEach(function (a, i) { lines.push((i + 1) + '. ' + a); });
    lines.push('');
  }

  var decisions = splitLines_(meeting.decisions);
  if (decisions.length) {
    lines.push('✅ มติที่ประชุม');
    decisions.forEach(function (d) { lines.push('• ' + d); });
    lines.push('');
  }

  lines.push('📌 งานที่ต้องทำ (' + sorted.length + ')');
  sorted.forEach(function (it, i) {
    lines.push((i + 1) + '. ' + show(it.owner) + ' — ' + String(it.task).trim() +
      ' · ครบ ' + fmtDate_(it.due_date));
    if (String(it.note || '').trim()) {
      lines.push('    ต้องใช้: ' + String(it.note).trim());
    }
  });

  var openIssues = splitLines_(meeting.open_issues);
  if (openIssues.length) {
    lines.push('');
    lines.push('⏳ ประเด็นค้าง');
    openIssues.forEach(function (o) { lines.push('• ' + o); });
  }

  if (toDate_(meeting.next_meeting_at)) {
    lines.push('');
    lines.push('📅 ประชุมครั้งหน้า ' + fmtDateTime_(meeting.next_meeting_at));
  }
  var link = String(cfg_('SUMMARY_LINK') || '').trim();
  if (link) lines.push('🔗 สรุปฉบับเต็ม: ' + link);

  return lines.join('\n');
}
