import { describe, expect, it } from 'vitest'
import {
  CAPA_STATUS_LABEL,
  addAction,
  cancelCapa,
  capaNext,
  capaOfNcr,
  capaProblems,
  capaTabCounts,
  capaTabItems,
  causeFormOf,
  checkCapa,
  closedOn,
  dropAction,
  editAction,
  emptyActionForm,
  findingText,
  fixedOn,
  isLate,
  linkNcr,
  ncrCapaInfo,
  nextCapaNo,
  openCapa,
  parseAction,
  parseCause,
  parseCheck,
  parseOwner,
  problemKey,
  problemText,
  recentSameProblem,
  recurrencesAfterFix,
  recurringWithoutCapa,
  reopenCapa,
  rootCauseOf,
  saveCause,
  tickAction,
  verifyFrom,
  type Capa,
} from './capa'
import { cancelNcr, createNcr, type Ncr, type NcrDraft } from './ncr'

const at = (day: string, hours = 9, minutes = 0) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d, hours, minutes)
}

let seq = 0
/** NCR ปัญหา "รอยขีดข่วนหรือผิวไม่สวย · ฝาครอบ A-120" ถ้าไม่ระบุ */
function ncr(foundOn: string, over: Partial<NcrDraft> = {}): Ncr {
  seq++
  const draft: NcrDraft = {
    foundOn,
    stage: 'in-process',
    origin: 'ไลน์ปั๊ม 2',
    product: 'ฝาครอบ A-120',
    lot: '',
    defectType: 'รอยขีดข่วนหรือผิวไม่สวย',
    qty: 10,
    unit: 'ชิ้น',
    description: '',
    containment: '',
    reportedBy: 'อนันต์',
    ...over,
  }
  return createNcr(draft, `NCR-2026-${String(seq).padStart(4, '0')}`, [], at(foundOn, 8, seq % 60), `ncr-${seq}`)
}

const open = (source: Ncr, day = source.foundOn, no = 'CAPA-2026-0001') => openCapa(source, 'วิภา', no, at(day, 10), `capa-${no}`)

const analysed = (capa: Capa, day: string) => saveCause(capa, { whys: ['วางชิ้นงานซ้อนกัน', 'ไม่มีแผ่นคั่น'], by: 'วิภา' }, at(day, 11))

const act = (text: string, due: string, owner = 'สมชาย') => ({ text, owner, due })

/** CAPA ที่แก้เสร็จวัน `fixDay` (งานเดียว) */
function fixed(source: Ncr, fixDay: string, no = 'CAPA-2026-0001'): Capa {
  let capa = analysed(open(source, source.foundOn, no), source.foundOn)
  capa = addAction(capa, act('ทำชั้นวางเพิ่ม', fixDay), at(source.foundOn, 12), `a-${no}`)
  return tickAction(capa, `a-${no}`, at(fixDay, 15))
}

const reason = { by: 'วิภา', reason: 'เปิดซ้ำกับใบอื่น' }

describe('nextCapaNo', () => {
  it('continues from the highest number of the year and restarts each year', () => {
    expect(nextCapaNo([], 2026)).toBe('CAPA-2026-0001')
    expect(nextCapaNo(['CAPA-2026-0001', 'CAPA-2026-0007', 'CAPA-2025-0042'], 2026)).toBe('CAPA-2026-0008')
    expect(nextCapaNo(['CAPA-2026-0007'], 2027)).toBe('CAPA-2027-0001')
  })
})

describe('same problem', () => {
  it('is the same defect type and product, ignoring case and spaces', () => {
    const a = ncr('2026-12-01')
    const b = ncr('2026-12-02', { defectType: ' รอยขีดข่วนหรือผิวไม่สวย ', product: 'ฝาครอบ   a-120' })
    const c = ncr('2026-12-02', { product: 'ฝาครอบ A-121' })
    expect(problemKey(a)).toBe(problemKey(b))
    expect(problemKey(a)).not.toBe(problemKey(c))
    expect(problemText(b)).toBe('รอยขีดข่วนหรือผิวไม่สวย · ฝาครอบ a-120')
  })
})

describe('openCapa and linkNcr', () => {
  it('opens from an NCR in "หาสาเหตุ" with the owner in the history', () => {
    const source = ncr('2026-12-01')
    const capa = open(source)
    expect(capa).toMatchObject({ no: 'CAPA-2026-0001', status: 'analysis', owner: 'วิภา', ncrIds: [source.id], rootCause: null, actions: [], checks: [] })
    expect(capa.history).toEqual([
      { at: capa.createdAt, by: 'วิภา', action: 'open', text: `เปิดจาก ${source.no}: รอยขีดข่วนหรือผิวไม่สวย · ฝาครอบ A-120` },
    ])
  })

  it('needs an owner', () => {
    expect(parseOwner('  ')).toEqual({ ok: false, errors: { owner: 'ใส่ชื่อผู้รับผิดชอบ' } })
    expect(parseOwner(' วิภา ')).toEqual({ ok: true, value: 'วิภา' })
  })

  it('links more NCRs under the owner name and watches all their problems', () => {
    const source = ncr('2026-12-01')
    const other = ncr('2026-12-02', { product: 'ฝาครอบ A-121' })
    const capa = linkNcr(open(source), other, at('2026-12-02'))
    expect(capa.ncrIds).toEqual([source.id, other.id])
    expect(capa.history.at(-1)).toMatchObject({ by: 'วิภา', action: 'link', text: `ผูก ${other.no}: รอยขีดข่วนหรือผิวไม่สวย · ฝาครอบ A-121` })
    expect(capaProblems(capa, [source, other]).map((p) => p.text)).toEqual(['รอยขีดข่วนหรือผิวไม่สวย · ฝาครอบ A-120', 'รอยขีดข่วนหรือผิวไม่สวย · ฝาครอบ A-121'])
    expect(linkNcr(capa, other, at('2026-12-03'))).toBe(capa)
    expect(capaOfNcr([capa], other.id)).toBe(capa)
    expect(capaOfNcr([cancelCapa(capa, reason, at('2026-12-03'))], other.id)).toBeUndefined()
  })
})

describe('5 Why', () => {
  it('needs at least one answer and the analyst, skips blank answers and allows up to 5', () => {
    expect(parseCause({ whys: ['', ' '], by: '' })).toEqual({ ok: false, errors: { whys: 'ตอบ "ทำไม" อย่างน้อย 1 ข้อ', by: 'ใส่ชื่อผู้วิเคราะห์' } })
    expect(parseCause({ whys: [' ก ', '', 'ข'], by: ' วิภา ' })).toEqual({ ok: true, value: { whys: ['ก', 'ข'], by: 'วิภา' } })
    expect(parseCause({ whys: ['1', '2', '3', '4', '5', '6'], by: 'วิภา' })).toMatchObject({ ok: false, errors: { whys: 'ตอบได้ไม่เกิน 5 ข้อ' } })
  })

  it('opens 3 answer boxes, or as many as already answered', () => {
    const capa = open(ncr('2026-12-01'))
    expect(causeFormOf(capa, 'วิภา')).toEqual({ whys: ['', '', ''], by: 'วิภา' })
    const four = saveCause(capa, { whys: ['1', '2', '3', '4'], by: 'วิภา' }, at('2026-12-02'))
    expect(causeFormOf(four, 'สมชาย').whys).toEqual(['1', '2', '3', '4'])
  })

  it('moves to "กำลังแก้ไข" and the last answer is the root cause', () => {
    const capa = analysed(open(ncr('2026-12-01')), '2026-12-02')
    expect(capa.status).toBe('action')
    expect(rootCauseOf(capa)).toBe('ไม่มีแผ่นคั่น')
    expect(capa.history.at(-1)).toMatchObject({ by: 'วิภา', action: 'cause', text: 'บันทึกสาเหตุ: 1) วางชิ้นงานซ้อนกัน → 2) ไม่มีแผ่นคั่น' })
  })

  it('can be revised without changing the step, and the old cause stays in the history', () => {
    const capa = fixed(ncr('2026-12-01'), '2026-12-05')
    expect(capa.status).toBe('verify')
    const revised = saveCause(capa, { whys: ['วางชิ้นงานซ้อนกัน', 'แผ่นคั่นหมดบ่อย'], by: 'สมชาย' }, at('2026-12-06'))
    expect(revised.status).toBe('verify')
    expect(revised.history.map((h) => h.text)).toContain('บันทึกสาเหตุ: 1) วางชิ้นงานซ้อนกัน → 2) ไม่มีแผ่นคั่น')
    expect(revised.history.at(-1)).toMatchObject({ by: 'สมชาย', text: 'แก้สาเหตุ: 1) วางชิ้นงานซ้อนกัน → 2) แผ่นคั่นหมดบ่อย' })
    expect(saveCause(revised, { whys: ['วางชิ้นงานซ้อนกัน', 'แผ่นคั่นหมดบ่อย'], by: 'วิภา' }, at('2026-12-07'))).toBe(revised)
  })

  it('must come before corrective actions', () => {
    expect(() => addAction(open(ncr('2026-12-01')), act('ทำชั้นวาง', '2026-12-08'), at('2026-12-01'))).toThrow('ทำไม่ได้ในสถานะ "หาสาเหตุ"')
  })
})

describe('corrective actions (put and check)', () => {
  it('needs what, who and a due date that is not in the past; due defaults to 7 days', () => {
    expect(emptyActionForm('2026-12-09')).toEqual({ text: '', owner: '', due: '2026-12-16' })
    expect(parseAction({ text: ' ', owner: '', due: '' }, '2026-12-09')).toEqual({
      ok: false,
      errors: { text: 'บอกว่าจะทำอะไร', owner: 'ใส่ชื่อคนทำ', due: 'เลือกวันกำหนดเสร็จ' },
    })
    expect(parseAction({ text: 'ก', owner: 'ข', due: '2026-12-08' }, '2026-12-09')).toMatchObject({ ok: false, errors: { due: 'กำหนดเสร็จต้องไม่ก่อนวันนี้' } })
    expect(parseAction({ text: ' ก ', owner: ' ข ', due: '2026-12-09' }, '2026-12-09')).toEqual({ ok: true, value: { text: 'ก', owner: 'ข', due: '2026-12-09' } })
    // งานที่เลยกำหนดแล้วแก้ข้อความได้โดยไม่ต้องเลื่อนกำหนด
    expect(parseAction({ text: 'ก', owner: 'ข', due: '2026-12-08' }, '2026-12-09', '2026-12-08').ok).toBe(true)
  })

  it('moves to "รอตรวจผล" when every action is ticked, and back when one is unticked or added', () => {
    let capa = analysed(open(ncr('2026-12-01')), '2026-12-01')
    capa = addAction(capa, act('ทำชั้นวางเพิ่ม', '2026-12-08'), at('2026-12-01', 12), 'a1')
    capa = addAction(capa, act('อบรมพนักงาน', '2026-12-10', 'อนันต์'), at('2026-12-01', 12), 'a2')
    expect(capa.history.at(-1)).toMatchObject({ by: 'วิภา', action: 'add', text: 'เพิ่มงาน: อบรมพนักงาน — อนันต์ เสร็จภายใน 10 ธ.ค. 69' })

    capa = tickAction(capa, 'a1', at('2026-12-04'))
    expect(capa.status).toBe('action')
    expect(capa.actions[0].doneOn).toBe('2026-12-04')
    expect(capa.history.at(-1)).toMatchObject({ by: 'สมชาย', action: 'done', text: 'เสร็จ: ทำชั้นวางเพิ่ม' })

    capa = tickAction(capa, 'a2', at('2026-12-06'))
    expect(capa.status).toBe('verify')
    expect(fixedOn(capa)).toBe('2026-12-06')
    expect(verifyFrom(capa)).toBe('2027-01-05')
    expect(capa.history.at(-1)).toMatchObject({ by: 'อนันต์', text: 'เสร็จ: อบรมพนักงาน · แก้ไขครบทุกงาน รอตรวจผล' })

    const undone = tickAction(capa, 'a2', at('2026-12-07'))
    expect(undone.status).toBe('action')
    expect(undone.actions[1].doneOn).toBeNull()
    expect(fixedOn(undone)).toBeNull()
    expect(undone.history.at(-1)).toMatchObject({ action: 'undo', text: 'ยกเลิกการติ๊ก: อบรมพนักงาน · กลับไปกำลังแก้ไข' })

    const more = addAction(capa, act('แก้ WI', '2026-12-20'), at('2026-12-07'), 'a3')
    expect(more.status).toBe('action')
  })

  it('keeps cancelled actions visible, and they do not count', () => {
    let capa = analysed(open(ncr('2026-12-01')), '2026-12-01')
    capa = addAction(capa, act('ทำชั้นวางเพิ่ม', '2026-12-08'), at('2026-12-01'), 'a1')
    capa = addAction(capa, act('ซื้อถาดรอง', '2026-12-08'), at('2026-12-01'), 'a2')
    capa = tickAction(capa, 'a1', at('2026-12-03'))
    capa = dropAction(capa, 'a2', at('2026-12-04'))
    expect(capa.status).toBe('verify')
    expect(capa.actions.map((a) => a.cancelled)).toEqual([false, true])
    expect(capa.history.at(-1)).toMatchObject({ by: 'วิภา', action: 'drop', text: 'ยกเลิกงาน: ซื้อถาดรอง · แก้ไขครบทุกงาน รอตรวจผล' })
    expect(() => tickAction(capa, 'a2', at('2026-12-05'))).toThrow('ไม่พบงานนี้หรืองานถูกยกเลิกแล้ว')
    const none = dropAction(capa, 'a1', at('2026-12-05'))
    expect(none.status).toBe('action')
  })

  it('records what changed when an action is edited', () => {
    let capa = analysed(open(ncr('2026-12-01')), '2026-12-01')
    capa = addAction(capa, act('ทำชั้นวางเพิ่ม', '2026-12-08'), at('2026-12-01'), 'a1')
    const edited = editAction(capa, 'a1', act('ทำชั้นวางเพิ่ม 2 ชั้น', '2026-12-15'), at('2026-12-02'))
    expect(edited.actions[0]).toMatchObject({ text: 'ทำชั้นวางเพิ่ม 2 ชั้น', due: '2026-12-15' })
    expect(edited.history.at(-1)).toMatchObject({
      by: 'วิภา',
      action: 'edit',
      text: 'แก้งาน "ทำชั้นวางเพิ่ม": ทำอะไร: ทำชั้นวางเพิ่ม → ทำชั้นวางเพิ่ม 2 ชั้น · เสร็จภายใน: 8 ธ.ค. 69 → 15 ธ.ค. 69',
    })
    expect(editAction(edited, 'a1', act('ทำชั้นวางเพิ่ม 2 ชั้น', '2026-12-15'), at('2026-12-03'))).toBe(edited)
  })

  it('is late when not done after the due date', () => {
    const a = { id: 'a', text: 'ก', owner: 'ข', due: '2026-12-08', doneOn: null, cancelled: false }
    expect(isLate(a, '2026-12-08')).toBe(false)
    expect(isLate(a, '2026-12-09')).toBe(true)
    expect(isLate({ ...a, doneOn: '2026-12-09' }, '2026-12-10')).toBe(false)
    expect(isLate({ ...a, cancelled: true }, '2026-12-10')).toBe(false)
  })
})

describe('effectiveness check', () => {
  it('counts the same problem found after the fix day, from every linked NCR, up to today', () => {
    const source = ncr('2026-11-01')
    const other = ncr('2026-11-02', { product: 'ฝาครอบ A-121' })
    const capa = linkNcr(fixed(source, '2026-11-10'), other, at('2026-11-10', 16))
    const sameDay = ncr('2026-11-10')
    const again = ncr('2026-11-20')
    const againOther = ncr('2026-11-25', { product: 'ฝาครอบ A-121' })
    const cancelled = cancelNcr(ncr('2026-11-21'), reason, at('2026-11-21'))
    const elsewhere = ncr('2026-11-22', { defectType: 'บุบ แตก ร้าว' })
    const later = ncr('2026-12-20')
    const all = [source, other, sameDay, again, againOther, cancelled, elsewhere, later]
    expect(recurrencesAfterFix(capa, all, '2026-12-09').map((n) => n.no)).toEqual([again.no, againOther.no])
    expect(findingText(capa, all, '2026-12-09')).toBe(`พบซ้ำ 2 ครั้งหลังแก้เสร็จ (10 พ.ย. 69): ${again.no}, ${againOther.no}`)
    expect(findingText(capa, [source, other], '2026-12-11')).toBe('ไม่พบซ้ำใน 31 วันหลังแก้เสร็จ (10 พ.ย. 69)')
  })

  it('needs a result and the checker, and a note when not effective or when the problem came back', () => {
    expect(parseCheck({ effective: null, note: '', by: '' }, false)).toEqual({ ok: false, errors: { effective: 'เลือกผลตรวจ', by: 'ใส่ชื่อผู้ตรวจผล' } })
    expect(parseCheck({ effective: false, note: '', by: 'วิภา' }, false)).toMatchObject({ ok: false, errors: { note: 'บอกว่าทำไมยังไม่ได้ผล' } })
    expect(parseCheck({ effective: true, note: '', by: 'วิภา' }, true)).toMatchObject({ ok: false, errors: { note: 'มีของเสียซ้ำหลังแก้ — บอกเหตุผลที่ยังถือว่าได้ผล' } })
    expect(parseCheck({ effective: true, note: '', by: ' วิภา ' }, false)).toEqual({ ok: true, value: { effective: true, note: '', by: 'วิภา' } })
  })

  it('closes when effective and keeps what the app counted', () => {
    const capa = fixed(ncr('2026-11-01'), '2026-11-10')
    const closed = checkCapa(capa, { effective: true, note: '', by: 'ประเสริฐ' }, 'ไม่พบซ้ำใน 31 วันหลังแก้เสร็จ (10 พ.ย. 69)', at('2026-12-11'))
    expect(closed.status).toBe('closed')
    expect(closedOn(closed)).toBe('2026-12-11')
    expect(fixedOn(closed)).toBe('2026-11-10')
    expect(closed.checks).toEqual([
      { effective: true, finding: 'ไม่พบซ้ำใน 31 วันหลังแก้เสร็จ (10 พ.ย. 69)', note: '', by: 'ประเสริฐ', at: at('2026-12-11').toISOString() },
    ])
    expect(closed.history.at(-1)).toMatchObject({ by: 'ประเสริฐ', action: 'check', text: 'ตรวจผล: ได้ผล ปิด CAPA — ไม่พบซ้ำใน 31 วันหลังแก้เสร็จ (10 พ.ย. 69)' })
    expect(() => addAction(closed, act('ก', '2026-12-20'), at('2026-12-12'))).toThrow('ทำไม่ได้ในสถานะ "ปิดแล้ว"')
  })

  it('goes back to corrective action when not effective, and needs new work before the next check', () => {
    const capa = fixed(ncr('2026-11-01'), '2026-11-10')
    const failed = checkCapa(capa, { effective: false, note: 'ยังพบรอยที่ล็อตใหม่', by: 'วิภา' }, 'พบซ้ำ 1 ครั้ง', at('2026-12-11'))
    expect(failed.status).toBe('action')
    expect(fixedOn(failed)).toBeNull()
    expect(capaNext(failed, [], '2026-12-11')).toEqual({ text: 'ไม่ได้ผล — ต้องเพิ่มงานแก้ไข', tone: 'warn', date: null })
    // แก้ข้อความงานเดิมเฉย ๆ ไม่ทำให้กลับไปรอตรวจผล
    const edited = editAction(failed, 'a-CAPA-2026-0001', act('ทำชั้นวางเพิ่มและติดป้าย', '2026-11-10'), at('2026-12-11', 11))
    expect(edited.status).toBe('action')
    let next = addAction(edited, act('เปลี่ยนวัสดุแผ่นคั่น', '2026-12-20'), at('2026-12-11', 12), 'new')
    next = tickAction(next, 'new', at('2026-12-18'))
    expect(next.status).toBe('verify')
    expect(fixedOn(next)).toBe('2026-12-18')
  })

  it('is only possible while waiting for the check', () => {
    const capa = analysed(open(ncr('2026-12-01')), '2026-12-01')
    expect(() => checkCapa(capa, { effective: true, note: '', by: 'วิภา' }, '', at('2026-12-02'))).toThrow('ทำไม่ได้ในสถานะ "กำลังแก้ไข"')
  })
})

describe('cancel and reopen', () => {
  it('cancels with a reason and reopens to the step the data says', () => {
    const fresh = open(ncr('2026-12-01'))
    const cancelled = cancelCapa(fresh, reason, at('2026-12-02'))
    expect(cancelled).toMatchObject({ status: 'cancelled', cancellation: { by: 'วิภา', reason: 'เปิดซ้ำกับใบอื่น' } })
    expect(reopenCapa(cancelled, { by: 'สมชาย', reason: 'ไม่ได้ซ้ำ' }, at('2026-12-03'))).toMatchObject({ status: 'analysis', cancellation: null })

    let working = analysed(open(ncr('2026-12-01')), '2026-12-01')
    working = addAction(working, act('ก', '2026-12-08'), at('2026-12-01'), 'a1')
    const back = reopenCapa(cancelCapa(working, reason, at('2026-12-02')), reason, at('2026-12-03'))
    expect(back.status).toBe('action')

    const closed = checkCapa(fixed(ncr('2026-11-01'), '2026-11-10'), { effective: true, note: '', by: 'วิภา' }, '', at('2026-12-11'))
    const reopened = reopenCapa(closed, { by: 'วิภา', reason: 'ลูกค้าแจ้งปัญหาเดิมอีก' }, at('2026-12-20'))
    expect(reopened.status).toBe('verify')
    expect(reopened.history.at(-1)).toMatchObject({ action: 'reopen', text: 'เปิดกลับเป็น "รอตรวจผล": ลูกค้าแจ้งปัญหาเดิมอีก' })
    expect(() => cancelCapa(closed, reason, at('2026-12-12'))).toThrow(`ทำไม่ได้ในสถานะ "${CAPA_STATUS_LABEL.closed}"`)
  })
})

describe('next step and list', () => {
  it('gives 7 days to find the cause', () => {
    const capa = open(ncr('2026-12-01'))
    expect(capaNext(capa, [], '2026-12-08')).toEqual({ text: 'หาสาเหตุภายใน 8 ธ.ค. 69', tone: null, date: '2026-12-08' })
    expect(capaNext(capa, [], '2026-12-09')).toEqual({ text: 'เกินกำหนดหาสาเหตุ 7 วัน', tone: 'danger', date: '2026-12-08' })
  })

  it('shows progress and late actions while fixing', () => {
    let capa = analysed(open(ncr('2026-12-01')), '2026-12-01')
    expect(capaNext(capa, [], '2026-12-02')).toEqual({ text: 'ต้องจดงานแก้ไข', tone: null, date: null })
    capa = addAction(capa, act('ก', '2026-12-05'), at('2026-12-01'), 'a1')
    capa = addAction(capa, act('ข', '2026-12-08'), at('2026-12-01'), 'a2')
    capa = addAction(capa, act('ค', '2026-12-20'), at('2026-12-01'), 'a3')
    capa = tickAction(capa, 'a1', at('2026-12-04'))
    expect(capaNext(capa, [], '2026-12-08')).toEqual({ text: 'งานเสร็จ 1/3 · ถัดไป 8 ธ.ค. 69', tone: null, date: '2026-12-08' })
    expect(capaNext(capa, [], '2026-12-09')).toEqual({ text: 'งานเลยกำหนด 1 งาน · เสร็จ 1/3', tone: 'danger', date: '2026-12-08' })
  })

  it('tells when to check, and warns when the problem came back after the fix', () => {
    const source = ncr('2026-11-01')
    const capa = fixed(source, '2026-11-10')
    expect(capaNext(capa, [source], '2026-12-09')).toEqual({ text: 'ตรวจผลได้ 10 ธ.ค. 69', tone: null, date: '2026-12-10' })
    expect(capaNext(capa, [source], '2026-12-10')).toEqual({ text: 'ถึงเวลาตรวจผล', tone: 'warn', date: '2026-12-10' })
    expect(capaNext(capa, [source, ncr('2026-11-15')], '2026-12-09')).toEqual({ text: 'เกิดซ้ำหลังแก้ 1 ครั้ง', tone: 'danger', date: '2026-12-10' })
  })

  it('lists what needs attention first, then by the next date', () => {
    const today = '2026-12-09'
    const lateCause = open(ncr('2026-11-20'), '2026-11-20', 'CAPA-2026-0001')
    const dueCheck = fixed(ncr('2026-11-01'), '2026-11-08', 'CAPA-2026-0002')
    let soon = analysed(open(ncr('2026-12-05'), '2026-12-05', 'CAPA-2026-0003'), '2026-12-05')
    soon = addAction(soon, act('ก', '2026-12-12'), at('2026-12-05'), 'x')
    const later = open(ncr('2026-12-08'), '2026-12-08', 'CAPA-2026-0004')
    const closed = checkCapa(fixed(ncr('2026-10-01'), '2026-10-05', 'CAPA-2026-0005'), { effective: true, note: '', by: 'วิภา' }, '', at('2026-11-05'))
    const cancelled = cancelCapa(open(ncr('2026-12-01'), '2026-12-01', 'CAPA-2026-0006'), reason, at('2026-12-02'))
    const capas = [later, closed, soon, dueCheck, cancelled, lateCause]
    expect(capaTabItems(capas, [], 'active', today).map((c) => c.no)).toEqual(['CAPA-2026-0001', 'CAPA-2026-0002', 'CAPA-2026-0003', 'CAPA-2026-0004'])
    expect(capaTabItems(capas, [], 'closed', today).map((c) => c.no)).toEqual(['CAPA-2026-0005'])
    expect(capaTabItems(capas, [], 'all', today).map((c) => c.no)).toEqual([
      'CAPA-2026-0004',
      'CAPA-2026-0003',
      'CAPA-2026-0006',
      'CAPA-2026-0001',
      'CAPA-2026-0002',
      'CAPA-2026-0005',
    ])
    expect(capaTabCounts(capas)).toEqual({ active: 4, closed: 1, all: 6 })
  })
})

describe('recurrence warnings', () => {
  it('counts the same problem in the 90 days up to this NCR, in the order they were found', () => {
    const old = ncr('2026-09-10') // 90 วันก่อน 9 ธ.ค. — นอกช่วง
    const first = ncr('2026-09-11') // วันที่ 90 ของช่วง
    const cancelled = cancelNcr(ncr('2026-10-01'), reason, at('2026-10-01'))
    const sameDayEarlier = ncr('2026-12-09')
    const self = ncr('2026-12-09')
    const sameDayLater = ncr('2026-12-09')
    const after = ncr('2026-12-10')
    const elsewhere = ncr('2026-12-01', { product: 'ตลับ C-9' })
    const all = [old, first, cancelled, sameDayEarlier, self, sameDayLater, after, elsewhere]
    expect(recentSameProblem(self, all).map((n) => n.no)).toEqual([first.no, sameDayEarlier.no, self.no])
  })

  it('suggests a CAPA from the 3rd time in 90 days, for customer complaints, and after a fix', () => {
    const a = ncr('2026-11-01')
    const b = ncr('2026-11-20')
    const c = ncr('2026-12-01')
    expect(ncrCapaInfo(b, [a, b, c], [])).toMatchObject({ capa: null, active: null, reasons: [] })
    expect(ncrCapaInfo(b, [a, b, c], []).recent).toHaveLength(2)
    expect(ncrCapaInfo(c, [a, b, c], []).reasons).toEqual(['พบครั้งที่ 3 ใน 90 วัน'])

    const complaint = ncr('2026-12-01', { stage: 'customer', origin: 'บจก. ไทยออโต้พาร์ท', defectType: 'บุบ แตก ร้าว' })
    expect(ncrCapaInfo(complaint, [complaint], []).reasons).toEqual(['ลูกค้าแจ้ง'])

    const closed = checkCapa(fixed(a, '2026-11-05'), { effective: true, note: '', by: 'วิภา' }, '', at('2026-11-06'))
    const info = ncrCapaInfo(b, [a, b, c], [closed])
    expect(info.afterFix).toEqual({ capa: closed, fixed: '2026-11-05' })
    expect(info.reasons).toEqual(['เกิดซ้ำหลังแก้ไขใน CAPA-2026-0001 (แก้เสร็จ 5 พ.ย. 69)'])
    expect(ncrCapaInfo(a, [a, b, c], [closed])).toMatchObject({ capa: closed, reasons: [] })

    const cancelled = cancelNcr(ncr('2026-12-02', { stage: 'customer' }), reason, at('2026-12-02'))
    expect(ncrCapaInfo(cancelled, [cancelled], []).reasons).toEqual([])
  })

  it('offers the CAPA already working on the same problem instead', () => {
    const a = ncr('2026-11-01')
    const b = ncr('2026-11-20')
    const c = ncr('2026-12-01')
    const working = open(a)
    expect(ncrCapaInfo(c, [a, b, c], [working])).toMatchObject({ capa: null, active: working, reasons: [] })
    const cancelled = cancelCapa(working, reason, at('2026-12-02'))
    expect(ncrCapaInfo(c, [a, b, c], [cancelled])).toMatchObject({ active: null, reasons: ['พบครั้งที่ 3 ใน 90 วัน'] })
  })

  it('lists problems found 3 times in the last 90 days without a CAPA working on them', () => {
    const today = '2026-12-09'
    const scratch = [ncr('2026-09-11'), ncr('2026-10-15'), ncr('2026-12-01')]
    const dent = [ncr('2026-09-10', { defectType: 'บุบ แตก ร้าว' }), ncr('2026-10-01', { defectType: 'บุบ แตก ร้าว' }), ncr('2026-12-02', { defectType: 'บุบ แตก ร้าว' })]
    const label = [1, 2, 3, 4].map((d) => ncr(`2026-12-0${d}`, { defectType: 'ฉลากหรือบรรจุภัณฑ์ผิด', product: 'ชุดประกอบ B-45' }))
    const all = [...scratch, ...dent, ...label]
    const found = recurringWithoutCapa(all, [], today)
    // บุบ: ใบแรกพบเกิน 90 วันแล้ว เหลือ 2 ครั้ง
    expect(found.map((r) => [r.text, r.ncrs.length])).toEqual([
      ['ฉลากหรือบรรจุภัณฑ์ผิด · ชุดประกอบ B-45', 4],
      ['รอยขีดข่วนหรือผิวไม่สวย · ฝาครอบ A-120', 3],
    ])
    expect(found[0].fixedBy).toBeNull()

    const working = open(label[0])
    expect(recurringWithoutCapa(all, [working], today).map((r) => r.ncrs.length)).toEqual([3])
    expect(recurringWithoutCapa(all, [cancelCapa(working, reason, at('2026-12-05'))], today)).toHaveLength(2)
  })

  it('counts only what came after the latest fix, and warns from the first time', () => {
    const today = '2026-12-09'
    const before = [ncr('2026-10-01'), ncr('2026-10-10'), ncr('2026-10-20')]
    const closed = checkCapa(fixed(before[2], '2026-10-25'), { effective: true, note: '', by: 'วิภา' }, '', at('2026-11-25'))
    expect(recurringWithoutCapa(before, [closed], today)).toEqual([])
    const again = ncr('2026-12-03')
    expect(recurringWithoutCapa([...before, again], [closed], today)).toEqual([
      { key: problemKey(again), text: problemText(again), ncrs: [again], fixedBy: { capa: closed, fixed: '2026-10-25' } },
    ])
  })
})
