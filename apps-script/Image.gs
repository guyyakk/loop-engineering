/**
 * Image.gs — ข้อมูลสำหรับรูปสรุป และการเก็บรูปลง Drive
 *
 * ตัวรูปวาดในเบราว์เซอร์ของผู้ใช้ (FormUi.html → drawSummary) ด้วย canvas เพราะ
 *  - ต้องได้เลย์เอาต์ตามเทมเพลต: Google Slides กำหนดขนาดหน้าไม่ได้ (Presentations.create ไม่สนใจ
 *    pageSize ได้ 16:9 เสมอ) เนื้อหาเยอะตัวหนังสือจึงถูกย่อจนเล็ก
 *  - ผู้ใช้เลือกสีก่อนบันทึก ต้องเห็นผลทันที ไม่ใช่รอ Slides วาดใหม่ 10–20 วินาทีต่อครั้ง
 * ฝั่งเซิร์ฟเวอร์จึงเหลือ 2 งาน: เตรียมข้อมูลที่จัดรูปแบบแล้ว และเก็บ PNG ที่ได้ลง Drive
 */

var IMAGE_MAX_BYTES = 15 * 1024 * 1024;

/**
 * ข้อมูลทั้งหมดที่รูปต้องใช้ จัดรูปแบบเสร็จแล้ว (วันที่ไทย ชื่อย่อ เรียงงาน)
 * แยกจากการวาด เพื่อให้เทสต์ตรวจได้ว่า "ข้อมูลครบและถูกไหม" โดยไม่ต้องมีเบราว์เซอร์
 */
function imageModel_(meeting, items) {
  var sorted = sortItems_(items);
  // ในรูปทุกชื่อแสดงเป็น "ชื่อ + อักษรแรกของนามสกุล." (ชื่อเต็มอยู่ในชีต)
  var show = displayNamer_(meetingNames_(meeting, sorted));
  var next = toDate_(meeting.next_meeting_at);
  var base = toDate_(meeting.date) || new Date();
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
    next_date: next ? fmtDate_(next) : '',
    next_time: next ? Utilities.formatDate(next, tz_(), 'HH:mm') : '',
    meeting_id: String(meeting.meeting_id || '').trim(),
    // เวลาออกรูปฉบับนี้ — มีค่าเฉพาะเมื่อแก้แล้วปิดซ้ำหลังปิดครั้งแรกเกิน 5 นาที
    revised_at: revisedAt_(meeting.sent_at, new Date()),
    items: sorted.map(function (it) {
      return {
        task: String(it.task || '').trim(),
        owner: show(it.owner) || '-',
        due: fmtDate_(it.due_date),
        urgency: urgencyOf_(it.due_date, base),
        need: String(it.note || '').trim()
      };
    })
  };
}

/**
 * สีของวันครบกำหนดในรูป ตามระยะห่างจากวันประชุม (ไม่ใช่ตามความสำคัญ)
 *   soon  = เลยกำหนดแล้ว หรือภายใน 30 วัน  → แดง
 *   mid   = 31–60 วัน                      → ส้ม
 *   later = มากกว่า 60 วัน                  → สีหลักของรูป
 * นับจากวันประชุม ไม่ใช่วันนี้ รูปที่ออกซ้ำทีหลังจะได้สีเดิม
 */
function urgencyOf_(due, base) {
  var d = toDate_(due);
  if (!d) return 'later';
  var days = Math.round((dayOnly_(d) - dayOnly_(base)) / 86400000);
  return days <= 30 ? 'soon' : days <= 60 ? 'mid' : 'later';
}

/** คืนเวลาออกรูปถ้าห่างจากเวลาปิดประชุมเกิน 5 นาที (ถือว่าเป็นฉบับแก้ไข) ไม่งั้นคืนค่าว่าง */
function revisedAt_(closedAt, now) {
  var c = toDate_(closedAt);
  if (!c || now.getTime() - c.getTime() < 5 * 60 * 1000) return '';
  return fmtDateTime_(now);
}

/**
 * เก็บ PNG ที่เบราว์เซอร์ส่งมา (data URL) ลงโฟลเดอร์รูป
 * ตรวจว่าเป็น PNG จริงจากหัวไฟล์ ไม่เชื่อแค่ข้อความนำหน้า และไม่ลบฉบับก่อน —
 * ชื่อไฟล์มีเวลาต่อท้าย บันทึกซ้ำด้วยสีอื่นจะได้อีกไฟล์ ฉบับที่ส่งเข้ากลุ่มไปแล้วยังเปิดดูได้
 */
function savePng_(meetingId, dataUrl) {
  var m = /^data:image\/png;base64,([A-Za-z0-9+\/=]+)$/.exec(String(dataUrl || ''));
  if (!m) throw new Error('ข้อมูลรูปไม่ถูกต้อง (ต้องเป็นไฟล์ PNG)');
  var bytes = Utilities.base64Decode(m[1]);
  if (bytes.length < 8 || bytes[1] !== 80 || bytes[2] !== 78 || bytes[3] !== 71) {
    throw new Error('ข้อมูลรูปไม่ใช่ PNG');
  }
  if (bytes.length > IMAGE_MAX_BYTES) throw new Error('รูปใหญ่เกิน 15 MB');
  var name = String(meetingId || 'MOM') + '_' +
             Utilities.formatDate(new Date(), tz_(), 'yyyyMMdd-HHmmss') + '.png';
  var file = imageFolder_().createFile(Utilities.newBlob(bytes, 'image/png', name));
  return { url: file.getUrl(), name: name };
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
