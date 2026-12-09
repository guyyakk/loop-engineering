import { describe, expect, it } from 'vitest'
import { fromDateKey, type DateKey } from './dates'
import {
  cancelNcr,
  closeNcr,
  createNcr,
  decide,
  isOverdue,
  tabCounts,
  type DispositionLine,
  type Ncr,
  type NcrDraft,
} from './ncr'
import {
  addMonths,
  backlog,
  dispositionTotals,
  formatDayMonth,
  formatMonth,
  formatMonthShort,
  formatPercent,
  formatQtyByUnit,
  formatYearShort,
  foundIn,
  isMonthKey,
  monthDays,
  monthRange,
  monthSummary,
  monthlyTrend,
  pareto,
  PARETO_DIMENSIONS,
  resolveMonth,
  weekStart,
  weeklyTrend,
} from './report'

const today = '2026-12-08' // วันอังคาร

/** เวลาในวันนั้นตามเวลาเครื่อง */
const on = (day: DateKey, hour = 9) => {
  const d = fromDateKey(day)
  d.setHours(hour)
  return d
}

let seq = 0
const draft = (patch: Partial<NcrDraft>): NcrDraft => ({
  foundOn: today,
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
  ...patch,
})

interface Plan extends Partial<NcrDraft> {
  foundOn: DateKey
  decided?: DateKey
  lines?: DispositionLine[]
  redecided?: DateKey
  closed?: DateKey
  cancelled?: boolean
}

/** สร้าง NCR ผ่านฟังก์ชันเดียวกับหน้าจอ ประวัติจึงเหมือนของจริง */
function ncr({ decided, lines, redecided, closed, cancelled, ...patch }: Plan): Ncr {
  seq++
  const d = draft(patch)
  let n = createNcr(d, `NCR-2026-${String(seq).padStart(4, '0')}`, [], on(d.foundOn, 8), `id-${seq}`)
  const decision = () => ({ lines: lines ?? [{ kind: 'rework' as const, qty: d.qty }], by: 'วิภา', approvedBy: null, note: '' })
  if (decided) n = decide(n, decision(), on(decided, 10))
  if (redecided) n = decide(n, decision(), on(redecided, 10))
  if (closed) n = closeNcr(n, { by: 'วิภา', note: 'ผ่าน' }, on(closed, 15))
  if (cancelled) n = cancelNcr(n, { by: 'วิภา', reason: 'ซ้ำ' }, on(d.foundOn, 11))
  return n
}

describe('months and weeks', () => {
  it('steps months across years and knows the last day of each month', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2026-01', -1)).toBe('2025-12')
    expect(addMonths('2026-03', -11)).toBe('2025-04')
    expect(monthDays('2026-12')).toEqual({ first: '2026-12-01', last: '2026-12-31' })
    expect(monthDays('2026-02').last).toBe('2026-02-28')
    expect(monthDays('2028-02').last).toBe('2028-02-29')
  })

  it('starts weeks on Monday', () => {
    expect(weekStart('2026-12-08')).toBe('2026-12-07') // อังคาร → จันทร์
    expect(weekStart('2026-12-07')).toBe('2026-12-07')
    expect(weekStart('2026-12-06')).toBe('2026-11-30') // อาทิตย์เป็นวันสุดท้ายของสัปดาห์
    expect(weekStart('2027-01-01')).toBe('2026-12-28')
  })

  it('opens the current month for a missing, broken or future month', () => {
    expect(resolveMonth(null, today)).toBe('2026-12')
    expect(resolveMonth('2026-11', today)).toBe('2026-11')
    expect(resolveMonth('2026-13', today)).toBe('2026-12')
    expect(resolveMonth('2027-01', today)).toBe('2026-12')
    expect(resolveMonth('ปีนี้', today)).toBe('2026-12')
    expect(isMonthKey('2026-00')).toBe(false)
  })

  it('lets the month picker go back to the first month with an NCR', () => {
    expect(monthRange([], today)).toEqual({ first: '2026-12', last: '2026-12' })
    expect(monthRange([ncr({ foundOn: '2026-03-15' }), ncr({ foundOn: '2026-11-01' })], today)).toEqual({ first: '2026-03', last: '2026-12' })
  })

  it('writes Thai months, days and numbers', () => {
    expect(formatMonth('2026-12')).toBe('ธันวาคม 2569')
    expect(formatMonthShort('2027-01')).toBe('ม.ค.')
    expect(formatYearShort('2027-01')).toBe('70')
    expect(formatDayMonth('2026-12-07')).toBe('7 ธ.ค.')
    expect(formatPercent(0.315)).toBe('32%')
    expect(formatQtyByUnit([{ unit: 'ชิ้น', qty: 1200 }, { unit: 'กก.', qty: 2.5 }])).toBe('1,200 ชิ้น · 2.5 กก.')
  })
})

describe('monthSummary', () => {
  const november = [
    // ตัดสินใน 1 วัน ปิดใน 7 วัน
    ncr({ foundOn: '2026-11-03', decided: '2026-11-04', closed: '2026-11-10' }),
    // ตัดสินช้า (4 วัน) ปิดช้า (20 วัน)
    ncr({ foundOn: '2026-11-05', stage: 'incoming', origin: 'บจก. สยามสตีล', unit: 'แผ่น', qty: 40, lines: [{ kind: 'return', qty: 40 }], decided: '2026-11-09', closed: '2026-11-25' }),
    // ตัดสินทัน ยังไม่ปิดและเลย 14 วันแล้ว (อายุ 18 วัน)
    ncr({ foundOn: '2026-11-20', stage: 'final', origin: 'ไลน์ประกอบ 1', lines: [{ kind: 'rework', qty: 7 }, { kind: 'scrap', qty: 3 }], decided: '2026-11-21' }),
    // ยังไม่ตัดสินและเลย 2 วันแล้ว (อายุ 10 วัน) ยังไม่ถึงกำหนดปิด
    ncr({ foundOn: '2026-11-28' }),
    // ยกเลิก — ไม่นับ
    ncr({ foundOn: '2026-11-10', cancelled: true }),
    // ลูกค้าแจ้ง ตัดสินและปิดเร็ว
    ncr({ foundOn: '2026-11-15', stage: 'customer', origin: 'บจก. ไทยออโต้พาร์ท', qty: 6, lines: [{ kind: 'scrap', qty: 6 }], decided: '2026-11-15', closed: '2026-11-16' }),
    // ตรงขอบพอดี: ตัดสินวันที่ 2 ปิดวันที่ 14 = ทันกำหนด
    ncr({ foundOn: '2026-11-01', stage: 'incoming', origin: 'หจก. พลาสติกไทย', unit: 'กก.', qty: 5, lines: [{ kind: 'return', qty: 5 }], decided: '2026-11-03', closed: '2026-11-15' }),
    // แก้การตัดสินภายหลัง: นับเวลาจากการตัดสินครั้งแรก
    ncr({ foundOn: '2026-11-12', decided: '2026-11-13', redecided: '2026-11-20' }),
  ]
  const october = [ncr({ foundOn: '2026-10-30', stage: 'customer', origin: 'บจก. ไทยออโต้พาร์ท' }), ncr({ foundOn: '2026-10-02', cancelled: true })]
  const december = [ncr({ foundOn: '2026-12-01' })]
  const all = [...october, ...november, ...december]

  it('counts NCRs found in the month without the cancelled ones, against the month before', () => {
    const s = monthSummary(all, '2026-11', today)
    expect(s.found).toBe(7)
    expect(s.cancelled).toBe(1)
    expect(s.previous).toBe(1)
    expect(s.customer).toBe(1)
    expect(s.previousCustomer).toBe(1)
    expect(s.byStage.map((x) => [x.label, x.count])).toEqual([
      ['รับเข้า', 2],
      ['ระหว่างผลิต', 3],
      ['ก่อนส่ง', 1],
      ['ลูกค้าแจ้ง', 1],
    ])
    expect(s.status).toEqual({ open: 1, dispositioned: 2, closed: 4 })
  })

  it('splits decisions and closures into on time, late and not due yet', () => {
    const s = monthSummary(all, '2026-11', today)
    expect(s.decision).toEqual({ onTime: 5, late: 2, pending: 0 })
    expect(s.closing).toEqual({ onTime: 3, late: 3, pending: 1 })
    // ปิดแล้ว 4 ใบ: 7 + 20 + 1 + 14 วัน
    expect(s.avgCloseDays).toBe(10.5)
  })

  it('counts a fresh NCR as not due yet and has no closing time without a closed NCR', () => {
    const s = monthSummary(all, '2026-12', today)
    expect(s.found).toBe(1)
    expect(s.decision).toEqual({ onTime: 0, late: 1, pending: 0 })
    expect(s.closing).toEqual({ onTime: 0, late: 0, pending: 1 })
    expect(s.avgCloseDays).toBeNull()
    expect(monthSummary(all, '2026-09', today).found).toBe(0)
  })

  it('adds up the disposition of decided NCRs per unit', () => {
    const totals = dispositionTotals(foundIn(all, '2026-11'))
    expect(totals.map((t) => [t.label, formatQtyByUnit(t.qty)])).toEqual([
      ['แก้ไข/ทำใหม่', '27 ชิ้น'],
      ['ทิ้ง', '9 ชิ้น'],
      ['คืนผู้ขาย', '40 แผ่น · 5 กก.'],
    ])
  })
})

describe('pareto', () => {
  const byType = (types: [string, number][]) =>
    types.flatMap(([defectType, count]) => Array.from({ length: count }, () => ncr({ foundOn: '2026-11-10', defectType })))
  const defect = PARETO_DIMENSIONS.find((d) => d.value === 'defect')!.pick

  it('ranks by number of NCRs and marks the items that make up 80%', () => {
    const p = pareto(byType([['บุบ', 1], ['ขนาด', 3], ['รอย', 5], ['สี', 1]]), defect)
    expect(p.total).toBe(10)
    expect(p.rows.map((r) => [r.label, r.count, r.vital])).toEqual([
      ['รอย', 5, true],
      ['ขนาด', 3, true], // ถึง 80% พอดีที่แถวนี้
      ['บุบ', 1, false], // เท่ากันเรียงตามชื่อ
      ['สี', 1, false],
    ])
    expect(p.rows.map((r) => formatPercent(r.cumulative))).toEqual(['50%', '80%', '90%', '100%'])
    expect(p.vitalItems).toBe(2)
    expect(p.vitalShare).toBe(0.8)
    expect(p.rest).toBeNull()
  })

  it('treats names that differ only in case or spaces as one item', () => {
    const p = pareto(
      [
        ncr({ foundOn: '2026-11-10', product: 'ฝาครอบ A-120', qty: 10 }),
        ncr({ foundOn: '2026-11-11', product: ' ฝาครอบ  a-120', qty: 5 }),
        ncr({ foundOn: '2026-11-12', product: 'ฝาครอบ A-120', qty: 2, unit: 'กก.' }),
        ncr({ foundOn: '2026-11-12', product: 'ตลับ C-9' }),
      ],
      (n) => n.product,
    )
    expect(p.rows.map((r) => [r.label, r.count, formatQtyByUnit(r.qty)])).toEqual([
      ['ฝาครอบ A-120', 3, '15 ชิ้น · 2 กก.'],
      ['ตลับ C-9', 1, '10 ชิ้น'],
    ])
  })

  it('folds everything after the top 6 into one row, but shows a single leftover by name', () => {
    const nine = pareto(byType([['ก', 9], ['ข', 8], ['ค', 7], ['ง', 6], ['จ', 5], ['ฉ', 4], ['ช', 3], ['ซ', 2], ['ฌ', 1]]), defect)
    expect(nine.rows).toHaveLength(6)
    expect(nine.rest).toEqual({ items: 3, count: 6, share: 6 / 45, vital: false })
    const seven = pareto(byType([['ก', 7], ['ข', 6], ['ค', 5], ['ง', 4], ['จ', 3], ['ฉ', 2], ['ช', 1]]), defect)
    expect(seven.rows).toHaveLength(7)
    expect(seven.rest).toBeNull()
    // กระจายเท่า ๆ กัน: กลุ่ม 80% ยาวเลยอันดับที่แสดง และจำนวนเท่ากันจึงอยู่ในกลุ่มทั้งหมด
    const flat = pareto(byType(['ก', 'ข', 'ค', 'ง', 'จ', 'ฉ', 'ช', 'ซ', 'ฌ', 'ญ'].map((t) => [t, 1] as [string, number])), defect)
    expect(flat.vitalItems).toBe(10)
    expect(flat.rest?.vital).toBe(true)
  })

  it('keeps items with the same count on the same side of the 80% line', () => {
    // ถึง 80% พอดีที่ "ค" แต่ "ง" มีจำนวนเท่ากัน จึงอยู่ในกลุ่มด้วย ส่วน "จ" น้อยกว่าจึงอยู่นอกกลุ่ม
    const p = pareto(byType([['ก', 7], ['ข', 3], ['ค', 2], ['ง', 2], ['จ', 1]]), defect)
    expect(p.rows.map((r) => [r.label, r.vital])).toEqual([
      ['ก', true],
      ['ข', true],
      ['ค', true],
      ['ง', true],
      ['จ', false],
    ])
    expect(p.vitalItems).toBe(4)
    expect(p.vitalShare).toBe(14 / 15)
    // เส้น 80% ตกกลางกลุ่มที่มี 1 ใบเท่ากันหมด: ทุกรายการอยู่ในกลุ่ม ไม่ตัดตามลำดับตัวอักษร
    const small = pareto(byType([['ก', 2], ['ข', 1], ['ค', 1], ['ง', 1], ['จ', 1]]), defect)
    expect(small.rows.every((r) => r.vital)).toBe(true)
    expect(small.vitalShare).toBe(1)
  })

  it('counts lines from in-process and final checks, suppliers from incoming checks, and skips cancelled NCRs', () => {
    const items = [
      ncr({ foundOn: '2026-11-10', stage: 'in-process', origin: 'ไลน์ปั๊ม 2' }),
      ncr({ foundOn: '2026-11-10', stage: 'final', origin: 'ไลน์ประกอบ 1' }),
      ncr({ foundOn: '2026-11-10', stage: 'incoming', origin: 'บจก. สยามสตีล' }),
      ncr({ foundOn: '2026-11-10', stage: 'customer', origin: 'บจก. ไทยออโต้พาร์ท' }),
      ncr({ foundOn: '2026-11-10', stage: 'incoming', origin: 'บจก. สยามสตีล', cancelled: true }),
    ]
    const pick = (value: string) => PARETO_DIMENSIONS.find((d) => d.value === value)!.pick
    expect(pareto(items, pick('line')).rows.map((r) => r.label)).toEqual(['ไลน์ประกอบ 1', 'ไลน์ปั๊ม 2'])
    expect(pareto(items, pick('supplier')).rows.map((r) => [r.label, r.count])).toEqual([['บจก. สยามสตีล', 1]])
    expect(pareto([], pick('defect'))).toEqual({ total: 0, rows: [], rest: null, vitalItems: 0, vitalShare: 0 })
  })
})

describe('trends', () => {
  const items = [
    ncr({ foundOn: '2025-12-31' }),
    ncr({ foundOn: '2026-06-15' }),
    ncr({ foundOn: '2026-06-16', cancelled: true }),
    ncr({ foundOn: '2026-11-01' }), // วันอาทิตย์ = สัปดาห์ของ 26 ต.ค.
    ncr({ foundOn: '2026-11-30' }),
    ncr({ foundOn: '2026-12-06' }), // วันอาทิตย์ = สัปดาห์ของ 30 พ.ย.
    ncr({ foundOn: '2026-12-08' }),
  ]

  it('shows 12 months up to the chosen month', () => {
    const trend = monthlyTrend(items, '2026-11', today)
    expect(trend).toHaveLength(12)
    expect(trend[0].key).toBe('2025-12')
    expect(trend[11].key).toBe('2026-11')
    expect(trend.filter((p) => p.count).map((p) => [p.key, p.count])).toEqual([
      ['2025-12', 1],
      ['2026-06', 1],
      ['2026-11', 2],
    ])
    expect(trend.filter((p) => p.selected).map((p) => p.key)).toEqual(['2026-11'])
    expect(trend.some((p) => p.current)).toBe(false)
    const now = monthlyTrend(items, '2026-12', today)
    expect(now[11]).toEqual({ key: '2026-12', count: 2, selected: true, current: true })
  })

  it('shows 13 Monday-to-Sunday weeks up to the end of a past month', () => {
    const trend = weeklyTrend(items, '2026-11', today)
    expect(trend).toHaveLength(13)
    expect(trend[0].key).toBe('2026-09-07')
    expect(trend[12].key).toBe('2026-11-30')
    expect(trend.filter((p) => p.selected).map((p) => p.key)).toEqual([
      '2026-10-26',
      '2026-11-02',
      '2026-11-09',
      '2026-11-16',
      '2026-11-23',
      '2026-11-30',
    ])
    expect(trend.filter((p) => p.count).map((p) => [p.key, p.count])).toEqual([
      ['2026-10-26', 1],
      ['2026-11-30', 2],
    ])
    expect(trend.some((p) => p.current)).toBe(false)
  })

  it('ends the weekly trend at this week for the current month', () => {
    const trend = weeklyTrend(items, '2026-12', today)
    expect(trend[12]).toEqual({ key: '2026-12-07', count: 1, selected: true, current: true })
    expect(trend.filter((p) => p.selected).map((p) => p.key)).toEqual(['2026-11-30', '2026-12-07'])
  })
})

describe('backlog', () => {
  const items = [
    ncr({ foundOn: '2026-12-07' }), // รอตัดสิน 1 วัน
    ncr({ foundOn: '2026-12-05' }), // รอตัดสิน 3 วัน = เกินกำหนดตัดสิน
    ncr({ foundOn: '2026-12-03', decided: '2026-12-04' }), // รอปิด 5 วัน
    ncr({ foundOn: '2026-11-23', decided: '2026-11-24' }), // รอปิด 15 วัน = เกินกำหนดปิด
    ncr({ foundOn: '2026-11-18' }), // รอตัดสิน 20 วัน
    ncr({ foundOn: '2026-11-18', decided: '2026-11-18', closed: '2026-11-20' }), // ปิดแล้ว — ไม่นับ
    ncr({ foundOn: '2026-11-01', cancelled: true }), // ยกเลิก — ไม่นับ
  ]

  it('groups open NCRs by age and status, matching the NCR list', () => {
    const b = backlog(items, today)
    expect(b.rows.map((r) => [r.label, r.open.count, r.open.overdue, r.dispositioned.count, r.dispositioned.overdue])).toEqual([
      ['0–2 วัน', 1, 0, 0, 0],
      ['3–7 วัน', 1, 1, 1, 0],
      ['8–14 วัน', 0, 0, 0, 0],
      ['เกิน 14 วัน', 1, 1, 1, 1],
    ])
    const counts = tabCounts(items)
    expect([b.open, b.dispositioned]).toEqual([counts.open, counts.dispositioned])
    const overdue = items.filter((n) => isOverdue(n, today))
    expect(b.overdue.map((n) => n.foundOn)).toEqual(['2026-11-18', '2026-11-23', '2026-12-05'])
    expect(new Set(b.overdue)).toEqual(new Set(overdue))
  })
})
