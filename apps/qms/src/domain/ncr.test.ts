import { describe, expect, it } from 'vitest'
import { addDays } from './dates'
import {
  ageText,
  can,
  cancelNcr,
  closeNcr,
  createNcr,
  decide,
  editNcr,
  emptyNcrForm,
  formOf,
  isOverdue,
  nextNcrNo,
  overdueReason,
  parseClose,
  parseDecision,
  parseNcrForm,
  parseQty,
  parseReason,
  recentValues,
  reopenNcr,
  searchNcrs,
  tabCounts,
  tabItems,
  toggleDisposition,
  type Ncr,
  type NcrDraft,
} from './ncr'

const today = '2026-12-03'
const now = new Date(2026, 11, 3, 9, 0)
const later = (minutes: number) => new Date(now.getTime() + minutes * 60_000)

const draft = (patch: Partial<NcrDraft> = {}): NcrDraft => ({
  foundOn: today,
  stage: 'in-process',
  origin: 'ไลน์ปั๊ม 2',
  product: 'ฝาครอบ A-120',
  lot: 'A120-2612-01',
  defectType: 'รอยขีดข่วนหรือผิวไม่สวย',
  qty: 100,
  unit: 'ชิ้น',
  description: '',
  containment: '',
  reportedBy: 'อนันต์',
  ...patch,
})

const make = (patch: Partial<NcrDraft> = {}, no = 'NCR-2026-0001', at = now): Ncr => createNcr(draft(patch), no, [], at)

const decided = (ncr = make()) => decide(ncr, { lines: [{ kind: 'rework', qty: 95 }, { kind: 'scrap', qty: 5 }], by: 'วิภา', approvedBy: null, note: '' }, later(10))

describe('NCR number', () => {
  it('starts at 0001 and continues from the highest number of the same year', () => {
    expect(nextNcrNo([], 2026)).toBe('NCR-2026-0001')
    expect(nextNcrNo(['NCR-2026-0001', 'NCR-2026-0003', 'NCR-2025-0042'], 2026)).toBe('NCR-2026-0004')
  })

  it('restarts every year', () => {
    expect(nextNcrNo(['NCR-2026-0120'], 2027)).toBe('NCR-2027-0001')
  })
})

describe('parseQty', () => {
  it('reads plain numbers, thousands separators and decimals', () => {
    expect(parseQty('10')).toBe(10)
    expect(parseQty('1,000')).toBe(1000)
    expect(parseQty(' 2.5 ')).toBe(2.5)
    expect(parseQty('1.23456')).toBe(1.235)
  })

  it('rejects zero, negatives and text', () => {
    for (const text of ['', '0', '-1', 'สิบ', '1e3', '.5']) expect(parseQty(text)).toBeNull()
  })
})

describe('NCR form', () => {
  it('names every missing required field, with the origin label of the chosen stage', () => {
    const result = parseNcrForm(emptyNcrForm(today, { stage: null, reportedBy: '' }), today)
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(Object.keys(result.errors).sort()).toEqual(['defectType', 'origin', 'product', 'qty', 'reportedBy', 'stage'])

    const incoming = parseNcrForm({ ...emptyNcrForm(today, { stage: 'incoming', reportedBy: 'มาลี' }) }, today)
    expect(!incoming.ok && incoming.errors.origin).toBe('ใส่ผู้ขาย')
  })

  it('does not accept a found date in the future', () => {
    const result = parseNcrForm({ ...formOf(draft()), foundOn: addDays(today, 1) }, today)
    expect(!result.ok && result.errors.foundOn).toBe('วันที่พบต้องไม่เกินวันนี้')
  })

  it('trims text and converts the quantity', () => {
    const result = parseNcrForm({ ...formOf(draft()), product: '  ฝาครอบ A-120 ', qty: '1,200', lot: ' L1 ' }, today)
    expect(result.ok && result.value).toMatchObject({ product: 'ฝาครอบ A-120', qty: 1200, lot: 'L1' })
  })
})

describe('status changes', () => {
  it('creates an open NCR with a create entry by the reporter', () => {
    const ncr = make()
    expect(ncr.status).toBe('open')
    expect(ncr.history).toEqual([{ at: now.toISOString(), by: 'อนันต์', action: 'create', text: 'บันทึก: รอยขีดข่วนหรือผิวไม่สวย 100 ชิ้น' }])
  })

  it('allows only the actions in the status table', () => {
    const open = make()
    const dispositioned = decided(open)
    const closed = closeNcr(dispositioned, { by: 'วิภา', note: 'ตรวจซ้ำผ่าน' }, later(20))
    const cancelled = cancelNcr(open, { by: 'วิภา', reason: 'ซ้ำ' }, later(20))
    const actions = ['decide', 'edit', 'close', 'cancel', 'reopen'] as const
    const allowed = (ncr: Ncr) => actions.filter((a) => can(ncr, a))
    expect(allowed(open)).toEqual(['decide', 'edit', 'cancel'])
    expect(allowed(dispositioned)).toEqual(['decide', 'edit', 'close', 'cancel'])
    expect(allowed(closed)).toEqual(['reopen'])
    expect(allowed(cancelled)).toEqual(['reopen'])
    expect(() => closeNcr(open, { by: 'วิภา', note: 'x' }, later(5))).toThrow('รอตัดสิน')
    expect(() => editNcr(closed, draft(), [], 'วิภา', later(30))).toThrow('ปิดแล้ว')
  })

  it('decides with split quantities and records who decided', () => {
    const ncr = decided()
    expect(ncr.status).toBe('dispositioned')
    expect(ncr.disposition).toMatchObject({ by: 'วิภา', approvedBy: null, lines: [{ kind: 'rework', qty: 95 }, { kind: 'scrap', qty: 5 }] })
    expect(ncr.history.at(-1)).toMatchObject({ by: 'วิภา', action: 'decide', text: 'ตัดสิน: แก้ไข/ทำใหม่ 95 ชิ้น, ทิ้ง 5 ชิ้น' })

    const redo = decide(ncr, { lines: [{ kind: 'use-as-is', qty: 100 }], by: 'สมชาย', approvedBy: 'ประเสริฐ', note: 'ลูกค้ายอมรับ' }, later(30))
    expect(redo.history.at(-1)?.text).toBe('แก้การตัดสิน: ใช้ตามสภาพ 100 ชิ้น · อนุมัติโดย ประเสริฐ · ลูกค้ายอมรับ')
  })

  it('closes with a verification note, and reopens back to awaiting closure', () => {
    const closed = closeNcr(decided(), { by: 'วิภา', note: 'แก้ไขแล้ว ตรวจซ้ำผ่าน' }, later(60))
    expect(closed.status).toBe('closed')
    expect(closed.closure).toEqual({ by: 'วิภา', note: 'แก้ไขแล้ว ตรวจซ้ำผ่าน', at: later(60).toISOString() })

    const reopened = reopenNcr(closed, { by: 'สมชาย', reason: 'ลูกค้าพบซ้ำ' }, later(90))
    expect(reopened.status).toBe('dispositioned')
    expect(reopened.closure).toBeNull()
    expect(reopened.disposition).toEqual(closed.disposition)
    expect(reopened.history.at(-1)?.text).toBe('เปิดกลับเป็น "รอปิด": ลูกค้าพบซ้ำ')
  })

  it('cancels instead of deleting and reopens to the status before', () => {
    const cancelled = cancelNcr(make(), { by: 'วิภา', reason: 'บันทึกซ้ำ' }, later(5))
    expect(cancelled).toMatchObject({ status: 'cancelled', no: 'NCR-2026-0001', cancellation: { by: 'วิภา', reason: 'บันทึกซ้ำ' } })
    expect(reopenNcr(cancelled, { by: 'วิภา', reason: 'ไม่ซ้ำ' }, later(6)).status).toBe('open')
    const cancelledAfterDecision = cancelNcr(decided(), { by: 'วิภา', reason: 'ผิดใบ' }, later(20))
    expect(reopenNcr(cancelledAfterDecision, { by: 'วิภา', reason: 'ถูกใบแล้ว' }, later(21)).status).toBe('dispositioned')
  })

  it('only ever appends to the history', () => {
    let ncr = make()
    const steps = [
      (n: Ncr) => editNcr(n, draft({ lot: 'L2' }), [], 'อนันต์', later(1)),
      (n: Ncr) => decided(n),
      (n: Ncr) => closeNcr(n, { by: 'วิภา', note: 'ผ่าน' }, later(30)),
      (n: Ncr) => reopenNcr(n, { by: 'วิภา', reason: 'ตรวจซ้ำ' }, later(40)),
      (n: Ncr) => cancelNcr(n, { by: 'วิภา', reason: 'ผิด' }, later(50)),
    ]
    for (const step of steps) {
      const next = step(ncr)
      expect(next.history.slice(0, ncr.history.length)).toEqual(ncr.history)
      expect(next.history).toHaveLength(ncr.history.length + 1)
      ncr = next
    }
    expect(ncr.history.map((h) => h.action)).toEqual(['create', 'edit', 'decide', 'close', 'reopen', 'cancel'])
  })
})

describe('edit', () => {
  it('records old and new values of every changed field', () => {
    const ncr = editNcr(make(), draft({ qty: 120, lot: '', origin: 'ไลน์ปั๊ม 3' }), [], 'วิภา', later(5))
    expect(ncr.history.at(-1)).toMatchObject({
      by: 'วิภา',
      action: 'edit',
      text: 'แก้ไข: ไลน์/ผู้ขาย/ลูกค้า: ไลน์ปั๊ม 2 → ไลน์ปั๊ม 3 · ล็อต: A120-2612-01 → (ว่าง) · จำนวน: 100 → 120',
    })
    expect(ncr.qty).toBe(120)
  })

  it('returns the same NCR when nothing changed', () => {
    const ncr = make()
    expect(editNcr(ncr, draft(), [], 'วิภา', later(5))).toBe(ncr)
  })

  it('records added and removed photos', () => {
    const ncr = createNcr(draft(), 'NCR-2026-0001', ['a', 'b'], now)
    expect(editNcr(ncr, draft(), ['b', 'c'], 'วิภา', later(5)).history.at(-1)?.text).toBe('แก้ไข: รูป: เพิ่ม 1 · ลบ 1')
  })

  it('clears the decision when the quantity or unit changes after deciding', () => {
    const changedQty = editNcr(decided(), draft({ qty: 110 }), [], 'วิภา', later(20))
    expect(changedQty).toMatchObject({ status: 'open', disposition: null })
    expect(changedQty.history.at(-1)?.text).toBe('แก้ไข: จำนวน: 100 → 110 · ล้างการตัดสินเดิม ต้องตัดสินใหม่')

    const changedLot = editNcr(decided(), draft({ lot: 'L9' }), [], 'วิภา', later(20))
    expect(changedLot.status).toBe('dispositioned')
    expect(changedLot.disposition).not.toBeNull()
  })
})

describe('decision form', () => {
  const ncr = make()

  it('gives the newly chosen disposition what is left of the quantity', () => {
    let qty = toggleDisposition({}, 'rework', 100)
    expect(qty).toEqual({ rework: '100' })
    qty = toggleDisposition({ rework: '80' }, 'scrap', 100)
    expect(qty).toEqual({ rework: '80', scrap: '20' })
    expect(toggleDisposition({ rework: '100' }, 'scrap', 100)).toEqual({ rework: '100', scrap: '' })
    expect(toggleDisposition({ rework: '80', scrap: '20' }, 'rework', 100)).toEqual({ scrap: '20' })
  })

  it('requires at least one disposition, matching total and who decided', () => {
    expect(parseDecision(ncr, { qty: {}, by: '', approvedBy: '', note: '' })).toEqual({
      ok: false,
      errors: { lines: 'เลือกอย่างน้อย 1 แบบ', by: 'ใส่ชื่อผู้ตัดสิน' },
    })
    const mismatch = parseDecision(ncr, { qty: { rework: '90', scrap: '5' }, by: 'วิภา', approvedBy: '', note: '' })
    expect(!mismatch.ok && mismatch.errors.lines).toBe('จำนวนรวม 95 ต้องเท่ากับจำนวนของเสีย 100 ชิ้น')
    const blank = parseDecision(ncr, { qty: { rework: '100', scrap: '' }, by: 'วิภา', approvedBy: '', note: '' })
    expect(!blank.ok && blank.errors.lines).toBe('ใส่จำนวนของทุกแบบที่เลือก')
  })

  it('requires an approver for use as is (concession)', () => {
    const missing = parseDecision(ncr, { qty: { 'use-as-is': '100' }, by: 'วิภา', approvedBy: ' ', note: '' })
    expect(!missing.ok && missing.errors.approvedBy).toBe('ใช้ตามสภาพต้องมีชื่อผู้อนุมัติ')
    const ok = parseDecision(ncr, { qty: { 'use-as-is': '100' }, by: 'วิภา', approvedBy: 'ประเสริฐ', note: ' ใช้ภายใน ' })
    expect(ok).toEqual({ ok: true, value: { lines: [{ kind: 'use-as-is', qty: 100 }], by: 'วิภา', approvedBy: 'ประเสริฐ', note: 'ใช้ภายใน' } })
  })

  it('drops the approver when use as is is not chosen and handles decimals', () => {
    const kg = make({ qty: 2.5, unit: 'กก.' })
    const result = parseDecision(kg, { qty: { scrap: '1.2', rework: '1.3' }, by: 'วิภา', approvedBy: 'ประเสริฐ', note: '' })
    expect(result).toEqual({
      ok: true,
      value: { lines: [{ kind: 'rework', qty: 1.3 }, { kind: 'scrap', qty: 1.2 }], by: 'วิภา', approvedBy: null, note: '' },
    })
  })

  it('requires name and note to close, and name and reason to cancel or reopen', () => {
    expect(parseClose({ by: '', note: ' ' })).toEqual({ ok: false, errors: { by: 'ใส่ชื่อผู้ปิด', note: 'บอกผลตรวจยืนยันว่าทำตามที่ตัดสินแล้ว' } })
    expect(parseReason({ by: 'วิภา', reason: '' })).toEqual({ ok: false, errors: { reason: 'ใส่เหตุผล' } })
  })
})

describe('age and overdue', () => {
  const foundDaysAgo = (days: number) => make({ foundOn: addDays(today, -days) })

  it('flags awaiting decision after 2 days', () => {
    expect(isOverdue(foundDaysAgo(2), today)).toBe(false)
    expect(overdueReason(foundDaysAgo(3), today)).toBe('เกินกำหนดตัดสิน 2 วัน')
  })

  it('flags not closed after 14 days, even when decided', () => {
    expect(isOverdue(decided(foundDaysAgo(14)), today)).toBe(false)
    expect(overdueReason(decided(foundDaysAgo(15)), today)).toBe('เกินกำหนดปิด 14 วัน')
    expect(overdueReason(foundDaysAgo(20), today)).toBe('เกินกำหนดปิด 14 วัน')
  })

  it('never flags closed or cancelled NCRs', () => {
    const old = decided(foundDaysAgo(30))
    expect(isOverdue(closeNcr(old, { by: 'วิภา', note: 'ผ่าน' }, now), today)).toBe(false)
    expect(isOverdue(cancelNcr(foundDaysAgo(30), { by: 'วิภา', reason: 'ซ้ำ' }, now), today)).toBe(false)
  })

  it('describes the age', () => {
    expect(ageText(make(), today)).toBe('พบวันนี้')
    expect(ageText(foundDaysAgo(3), today)).toBe('ค้าง 3 วัน')
    expect(ageText(closeNcr(decided(foundDaysAgo(4)), { by: 'วิภา', note: 'ผ่าน' }, now), today)).toBe('ปิดใน 4 วัน')
  })
})

describe('lists', () => {
  const a = make({ foundOn: addDays(today, -1) }, 'NCR-2026-0001', later(1))
  const b = make({ foundOn: addDays(today, -5), product: 'ตลับ C-9', lot: 'C9-11' }, 'NCR-2026-0002', later(2))
  const c = make({ foundOn: addDays(today, -2) }, 'NCR-2026-0003', later(3))
  const d = closeNcr(decided(make({}, 'NCR-2026-0004', later(4))), { by: 'วิภา', note: 'ผ่าน' }, later(50))
  const e = closeNcr(decided(make({}, 'NCR-2026-0005', later(5))), { by: 'วิภา', note: 'ผ่าน' }, later(40))
  const f = cancelNcr(make({ lot: 'ZZ-9' }, 'NCR-2026-0006', later(6)), { by: 'วิภา', reason: 'ซ้ำ' }, later(7))
  const all = [a, b, c, d, e, f]

  it('sorts awaiting decision overdue first, then oldest first', () => {
    expect(tabItems(all, 'open', today).map((n) => n.no)).toEqual(['NCR-2026-0002', 'NCR-2026-0003', 'NCR-2026-0001'])
  })

  it('sorts closed by latest closure and all by newest record', () => {
    expect(tabItems(all, 'closed', today).map((n) => n.no)).toEqual(['NCR-2026-0004', 'NCR-2026-0005'])
    expect(tabItems(all, 'all', today)[0].no).toBe('NCR-2026-0006')
    expect(tabCounts(all)).toEqual({ open: 3, dispositioned: 0, closed: 2, all: 6 })
  })

  it('searches every status with all words', () => {
    expect(searchNcrs(all, 'zz-9').map((n) => n.no)).toEqual(['NCR-2026-0006'])
    expect(searchNcrs(all, 'ตลับ  c9').map((n) => n.no)).toEqual(['NCR-2026-0002'])
    expect(searchNcrs(all, '0004').map((n) => n.status)).toEqual(['closed'])
    expect(searchNcrs(all, 'ตลับ ไม่มีคำนี้')).toEqual([])
    expect(searchNcrs(all, '   ')).toEqual([])
  })

  it('suggests recently used values once each, newest first', () => {
    expect(recentValues(all, (n) => n.product)).toEqual(['ฝาครอบ A-120', 'ตลับ C-9'])
    expect(recentValues(all, (n) => n.no, 2)).toEqual(['NCR-2026-0006', 'NCR-2026-0005'])
  })
})
