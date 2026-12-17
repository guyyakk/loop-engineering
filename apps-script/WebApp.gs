/**
 * WebApp.gs — เปิดฟอร์มจดประชุมเป็นลิงก์เดียว ไม่ต้องเปิดชีตและไม่ต้องหาเมนู
 *
 * ฟังก์ชันในไฟล์นี้ห้ามเรียก ui_() เด็ดขาด เพราะ SpreadsheetApp.getUi()
 * ใช้ได้เฉพาะตอนเปิดจากในชีต ถ้าเรียกจาก Web App จะพังทันที
 * ทุกอย่างที่ต้องคุยกับผู้ใช้จึงส่งเป็นข้อมูลกลับไปให้หน้าเว็บแสดงเอง
 */

function doGet() {
  return HtmlService.createHtmlOutputFromFile('FormUi')
    .setTitle('จดประชุม MOM')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * ทุกอย่างที่หน้าเว็บต้องใช้ตอนเปิด ในการเรียกครั้งเดียว
 * (เดิมแยกสองคำขอ แต่ละคำขอต้องปลุก Apps Script และตรวจสิทธิ์ใหม่ การเปิดหน้าจึงช้าเป็นสองเท่า)
 */
function webInit() {
  return guarded_('webInit', function () {
  assertAllowed_();
  // จัดชีต people ก่อนอ่าน รายชื่อที่ส่งกลับจะได้เรียบร้อยเสมอ แม้เพิ่มคนผ่านชีตโดยตรง
  // จัดไม่สำเร็จ (เช่นล็อกไม่ว่าง) ก็ไม่เป็นไร หน้าเว็บต้องเปิดได้ก่อน
  try { withDocumentLock_(tidyPeople_); } catch (e) { logError_('tidyPeople_', e); }
  var data = formInit();
  data.build = (typeof BUILD_STAMP === 'string' ? BUILD_STAMP : '');
  data.duplicate_names = duplicateNames_();
  return data;
  });
}

/**
 * ขั้นที่ 1 ของการปิดประชุม: บันทึก + ตรวจ แล้วบอกว่ากำลังจะปิดอะไร
 * ยังไม่ปิดจริง เพื่อให้คนได้ทวนก่อนกดยืนยัน
 */
function webPreview(p) {
  return guarded_('webPreview', function () {
  assertAllowed_();
  var saved = formSave(p, true);
  var meeting = findMeeting_(saved.meeting_id);
  return {
    meeting_id: saved.meeting_id,
    // ต้องส่งเวลาบันทึกใหม่กลับไปทุกครั้งที่บันทึก ไม่งั้นหน้าเว็บถือค่าเก่า
    // แล้วขั้นปิดประชุมที่ตามมาจะถูกมองว่ามีคนอื่นบันทึกคั่น (ขึ้น "ข้อมูลชนกัน" ทั้งที่แก้อยู่คนเดียว)
    updated_at: saved.updated_at,
    errors: saved.errors,
    warnings: saved.warnings,
    already_closed: String(meeting.status || '').toLowerCase() === STATUS.SENT,
    closed_at: fmtDateTime_(meeting.sent_at),
    decision_count: splitLines_(meeting.decisions).length,
    item_count: getItems_(saved.meeting_id).length
  };
  });
}

/**
 * ขั้นที่ 2: ปิดประชุม แล้วส่งข้อมูลสำหรับวาดรูปสรุปกลับไป
 *
 * รูปเป็นหลักฐานของมติ จึงประทับเวลาปิดประชุมครั้งแรกลงชีต (status = sent / sent_at)
 * และไม่เขียนทับเวลานั้นอีก ถ้าแก้แล้วกดปิดซ้ำ รูปใหม่จะติดป้าย "ฉบับแก้ไข"
 *
 * ตัวรูปวาดในเบราว์เซอร์ (ผู้ใช้เลือกสีก่อนแล้วค่อยกดบันทึกด้วย webSaveImage)
 * ฟังก์ชันนี้จึงจบเร็ว ไม่มีงานช้าค้างในล็อก
 */
function webFinish(p) {
  return guarded_('webFinish', function () {
  assertAllowed_();
  var prepared = withDocumentLock_(function () {
    var saved = formSaveCore_(p, true);
    if (saved.errors.length) return { ok: false, errors: saved.errors, updated_at: saved.updated_at };

    var id = saved.meeting_id;
    var meeting = findMeeting_(id);
    var out = { ok: true, meeting_id: id, updated_at: saved.updated_at, errors: [], warnings: saved.warnings };

    if (String(meeting.status || '').toLowerCase() === STATUS.SENT && toDate_(meeting.sent_at)) {
      out.already_closed = true;
    } else {
      setCell_(SHEET.MEETINGS, meeting._row, 'status', STATUS.SENT);
      setCell_(SHEET.MEETINGS, meeting._row, 'sent_at', new Date());
    }
    return out;
  });

  if (!prepared.ok) return prepared;

  var meeting = findMeeting_(prepared.meeting_id);
  var items = getItems_(prepared.meeting_id);
  prepared.closed_at = fmtDateTime_(meeting.sent_at);
  prepared.image = imageModel_(meeting, items);
  prepared.line_text = buildLineText_(meeting, items);
  return prepared;
  });
}

/**
 * เก็บรูปสรุปที่วาดในเบราว์เซอร์ลง Drive แล้วจดลิงก์ล่าสุดไว้ในชีต
 * เรียกเมื่อผู้ใช้เลือกสีแล้วกดบันทึก — บันทึกซ้ำด้วยสีอื่นได้ไฟล์ใหม่ ฉบับเก่าไม่ถูกลบ
 */
function webSaveImage(p) {
  return guarded_('webSaveImage', function () {
  assertAllowed_();
  var meeting = findMeeting_(p && p.meeting_id);
  var saved = savePng_(meeting.meeting_id, p && p.data);
  withDocumentLock_(function () {
    setCell_(SHEET.MEETINGS, meeting._row, 'image_url', saved.url);
  });
  return saved;
  });
}

/**
 * เริ่มประชุมใหม่: สร้างแถวเปล่าในชีตแล้วคืนข้อมูลฟอร์มของประชุมนั้น
 *
 * ต้องสร้างแถวจริงทันที ไม่ใช่แค่ล้างฟอร์มฝั่งหน้าเว็บ เพราะถ้าฟอร์มส่ง meeting_id ว่าง
 * ระบบจะถือว่าให้เขียนทับร่างล่าสุด ซึ่งจะไปทับประชุมที่เพิ่งปิดไป
 */
function webStartNew() {
  return guarded_('webStartNew', function () {
  assertAllowed_();
  return withDocumentLock_(function () {
    appendRowsByHeader_(SHEET.MEETINGS, [
      { meeting_id: nextMeetingId_(), date: new Date(), status: STATUS.DRAFT }
    ]);
    return formInit(); // ร่างล่าสุดคือแถวที่เพิ่งสร้าง
  });
  });
}

/**
 * เพิ่มคนใหม่เข้าทะเบียนรายชื่อจากหน้าฟอร์ม (ระหว่างประชุมมีคนมาเพิ่ม)
 *
 * ตั้งใจให้บันทึกลงชีต people จริง ไม่ใช่ใส่ชื่อเฉพาะประชุมนี้ เพราะถ้าไม่บันทึก
 * คนนั้นจะรับงานไม่ได้ (ไม่โผล่ใน dropdown ผู้รับผิดชอบ)
 * แผนกไม่บังคับ เพราะระหว่างประชุมมักยังไม่รู้ ค่อยเติมทีหลังในชีตได้
 *
 * ถ้าชื่อซ้ำกับที่มีอยู่แล้วจะไม่สร้างแถวใหม่ แต่ถือว่าเลือกคนเดิม
 * และถ้าคนนั้นถูกปิดใช้งานไว้ (active = no) จะเปิดกลับให้
 */
function webAddPerson(p) {
  return guarded_('webAddPerson', function () {
  assertAllowed_();
  var name = String((p && p.name) || '').trim();
  if (!name) throw new Error('ยังไม่ได้พิมพ์ชื่อ');
  if (looksLikeMultipleOwners_(name)) {
    throw new Error('ใส่ได้ทีละคน — ถ้ามีหลายคนให้เพิ่มทีละชื่อ');
  }

  var email = String((p && p.email) || '').trim();
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    throw new Error('รูปแบบอีเมลไม่ถูกต้อง: ' + email);
  }
  var dept = String((p && p.department) || '').trim();

  return withDocumentLock_(function () {
    var found = readTable_(SHEET.PEOPLE).filter(function (r) {
      return String(r.name || '').trim().toLowerCase() === name.toLowerCase();
    })[0];

    var status = 'added';
    if (found) {
      status = 'exists';
      name = String(found.name).trim(); // ใช้ตัวสะกดเดิมในทะเบียน กันชื่อเพี้ยนกันคนละแถว
      if (String(found.active || '').trim().toLowerCase() === 'no') {
        setCell_(SHEET.PEOPLE, found._row, 'active', 'yes');
        status = 'reactivated';
      }
      // เติมเฉพาะช่องที่ยังว่าง จะได้ไม่ไปทับข้อมูลที่คนอื่นกรอกไว้แล้ว
      if (email && !String(found.email || '').trim()) setCell_(SHEET.PEOPLE, found._row, 'email', email);
      if (dept && !String(found.department || '').trim()) setCell_(SHEET.PEOPLE, found._row, 'department', dept);
    } else {
      appendRowsByHeader_(SHEET.PEOPLE, [
        { name: name, email: email, department: dept, active: 'yes' }
      ]);
    }

    tidyPeople_();
    return { status: status, name: name, has_email: !!email, people: peopleList_() };
  });
  });
}

function findMeeting_(id) {
  var m = readTable_(SHEET.MEETINGS).filter(function (x) {
    return String(x.meeting_id).trim() === String(id).trim();
  })[0];
  if (!m) throw new Error('ไม่พบการประชุมรหัส ' + id + ' ในชีต');
  return m;
}
