import { addDays, dateKeyOf, daysBetween, fromDateKey, type DateKey } from './dates'
import {
  CLOSE_DUE_DAYS,
  DISPOSITIONS,
  DISPOSITION_DUE_DAYS,
  STAGES,
  ageDays,
  closedInDays,
  formatQty,
  isActive,
  isOverdue,
  type DispositionKind,
  type Ncr,
  type Stage,
} from './ncr'

// ตัวเลขของหน้าภาพรวมและรายงานประจำเดือน (ISO 9001:2015 ข้อ 9.1.3) — ฟังก์ชันล้วน คำนวณจาก NCR ที่มีอยู่ ไม่มีอะไรต้องกรอกเพิ่ม
// นับตามวันที่พบ และไม่นับใบที่ยกเลิก (บันทึกผิดหรือซ้ำ)

// ---------- เดือนและสัปดาห์ ----------

/** เดือนแบบ YYYY-MM */
export type MonthKey = string

const MONTH_KEY = /^\d{4}-(0[1-9]|1[0-2])$/

export const isMonthKey = (value: unknown): value is MonthKey => typeof value === 'string' && MONTH_KEY.test(value)

export const monthOf = (day: DateKey): MonthKey => day.slice(0, 7)

export function addMonths(month: MonthKey, n: number): MonthKey {
  const [y, m] = month.split('-').map(Number)
  const index = y * 12 + (m - 1) + n
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
}

/** วันแรกและวันสุดท้ายของเดือน */
export function monthDays(month: MonthKey): { first: DateKey; last: DateKey } {
  return { first: `${month}-01`, last: addDays(`${addMonths(month, 1)}-01`, -1) }
}

/** วันจันทร์ของสัปดาห์ที่มีวันนั้น */
export function weekStart(day: DateKey): DateKey {
  const weekday = fromDateKey(day).getDay() // 0 = อาทิตย์
  return addDays(day, -((weekday + 6) % 7))
}

/** เดือนจากที่อยู่ของหน้า: ไม่มี ผิดรูปแบบ หรือเป็นเดือนในอนาคต = เดือนปัจจุบัน */
export function resolveMonth(month: string | null, today: DateKey): MonthKey {
  const current = monthOf(today)
  return isMonthKey(month) && month <= current ? month : current
}

/** เดือนที่เลือกได้: ตั้งแต่เดือนแรกที่มี NCR ถึงเดือนปัจจุบัน */
export function monthRange(ncrs: Ncr[], today: DateKey): { first: MonthKey; last: MonthKey } {
  const last = monthOf(today)
  let first = last
  for (const n of ncrs) {
    const m = monthOf(n.foundOn)
    if (m < first) first = m
  }
  return { first, last }
}

const monthLong = new Intl.DateTimeFormat('th-TH', { month: 'long', year: 'numeric' })
const monthShort = new Intl.DateTimeFormat('th-TH', { month: 'short' })
const yearShort = new Intl.DateTimeFormat('th-TH', { year: '2-digit' })
const dayMonth = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short' })
const dayOnly = new Intl.DateTimeFormat('th-TH', { day: 'numeric' })

const firstDay = (month: MonthKey) => fromDateKey(`${month}-01`)

/** "ธันวาคม 2569" */
export const formatMonth = (month: MonthKey): string => monthLong.format(firstDay(month))
/** "ธ.ค." */
export const formatMonthShort = (month: MonthKey): string => monthShort.format(firstDay(month))
/** "69" (format ปีอย่างเดียวได้ "พ.ศ. 69" จึงดึงแค่ส่วนตัวเลข) */
export const formatYearShort = (month: MonthKey): string =>
  yearShort.formatToParts(firstDay(month)).find((p) => p.type === 'year')?.value ?? month.slice(2, 4)
/** "1 ธ.ค." */
export const formatDayMonth = (day: DateKey): string => dayMonth.format(fromDateKey(day))
/** "1" */
export const formatDay = (day: DateKey): string => dayOnly.format(fromDateKey(day))

const percentFmt = new Intl.NumberFormat('th-TH', { style: 'percent', maximumFractionDigits: 0 })
const daysFmt = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 1 })

/** 0.315 → "32%" */
export const formatPercent = (share: number): string => percentFmt.format(share)
/** 4.25 → "4.3" */
export const formatDays = (days: number): string => daysFmt.format(days)

// ---------- เลือก NCR ----------

/** NCR ที่นับในสถิติ: ไม่รวมใบที่ยกเลิก */
export const counted = (ncrs: Ncr[]): Ncr[] => ncrs.filter((n) => n.status !== 'cancelled')

/** NCR ที่พบในเดือนนั้น (รวมใบที่ยกเลิก — ใช้ counted() ต่อถ้าจะนับ) */
export const foundIn = (ncrs: Ncr[], month: MonthKey): Ncr[] => ncrs.filter((n) => monthOf(n.foundOn) === month)

// ---------- จำนวนของเสียแยกหน่วย ----------

export interface QtyByUnit {
  unit: string
  qty: number
}

const round3 = (n: number) => Math.round(n * 1000) / 1000

/** รวมจำนวนตามหน่วย มากสุดก่อน */
function addQty(list: QtyByUnit[], unit: string, qty: number): QtyByUnit[] {
  const found = list.some((q) => q.unit === unit)
  const next = found ? list.map((q) => (q.unit === unit ? { unit, qty: round3(q.qty + qty) } : q)) : [...list, { unit, qty }]
  return next.sort((a, b) => b.qty - a.qty || a.unit.localeCompare(b.unit, 'th'))
}

/** "120 ชิ้น · 5 กก." */
export const formatQtyByUnit = (list: QtyByUnit[]): string => list.map((q) => `${formatQty(q.qty)} ${q.unit}`).join(' · ')

// ---------- สรุปของเดือน ----------

export interface Timeliness {
  onTime: number
  late: number
  /** ยังไม่ได้ทำและยังไม่เลยกำหนด */
  pending: number
}

/** วันที่ตัดสินครั้งแรก (จากประวัติ — แก้การตัดสินภายหลังไม่ทำให้ช้าลง) */
export function firstDecisionDay(ncr: Ncr): DateKey | null {
  const entry = ncr.history.find((h) => h.action === 'decide')
  return entry ? dateKeyOf(entry.at) : null
}

const closeDay = (ncr: Ncr): DateKey | null => (ncr.status === 'closed' && ncr.closure ? dateKeyOf(ncr.closure.at) : null)

function timeliness(ncrs: Ncr[], dueDays: number, doneOn: (ncr: Ncr) => DateKey | null, today: DateKey): Timeliness {
  const result: Timeliness = { onTime: 0, late: 0, pending: 0 }
  for (const n of ncrs) {
    const done = doneOn(n)
    if (done) result[daysBetween(n.foundOn, done) <= dueDays ? 'onTime' : 'late']++
    else result[ageDays(n, today) > dueDays ? 'late' : 'pending']++
  }
  return result
}

export interface MonthSummary {
  month: MonthKey
  /** NCR ที่พบในเดือน ไม่รวมใบที่ยกเลิก */
  found: number
  previous: number
  /** ใบที่พบในเดือนแต่ยกเลิกแล้ว (ไม่นับรวม) */
  cancelled: number
  customer: number
  previousCustomer: number
  byStage: { stage: Stage; label: string; count: number }[]
  /** สถานะตอนนี้ของใบที่พบในเดือน */
  status: { open: number; dispositioned: number; closed: number }
  decision: Timeliness
  closing: Timeliness
  /** วันเฉลี่ยจากวันที่พบถึงวันที่ปิด ของใบที่ปิดแล้ว */
  avgCloseDays: number | null
}

export function monthSummary(ncrs: Ncr[], month: MonthKey, today: DateKey): MonthSummary {
  const all = foundIn(ncrs, month)
  const items = counted(all)
  const before = counted(foundIn(ncrs, addMonths(month, -1)))
  const isCustomer = (n: Ncr) => n.stage === 'customer'
  const count = (status: Ncr['status']) => items.filter((n) => n.status === status).length
  const closeDays = items.map(closedInDays).filter((d): d is number => d !== null)
  return {
    month,
    found: items.length,
    previous: before.length,
    cancelled: all.length - items.length,
    customer: items.filter(isCustomer).length,
    previousCustomer: before.filter(isCustomer).length,
    byStage: STAGES.map((s) => ({ stage: s.value, label: s.label, count: items.filter((n) => n.stage === s.value).length })),
    status: { open: count('open'), dispositioned: count('dispositioned'), closed: count('closed') },
    decision: timeliness(items, DISPOSITION_DUE_DAYS, firstDecisionDay, today),
    closing: timeliness(items, CLOSE_DUE_DAYS, closeDay, today),
    avgCloseDays: closeDays.length ? Math.round((closeDays.reduce((a, b) => a + b, 0) / closeDays.length) * 10) / 10 : null,
  }
}

export interface DispositionTotal {
  kind: DispositionKind
  label: string
  qty: QtyByUnit[]
}

/** จำนวนของเสียตามแบบการตัดสินและหน่วย ของใบที่ตัดสินแล้ว (รอปิดและปิดแล้ว) */
export function dispositionTotals(ncrs: Ncr[]): DispositionTotal[] {
  const totals = new Map<DispositionKind, QtyByUnit[]>()
  for (const n of counted(ncrs)) {
    if (!n.disposition) continue
    for (const line of n.disposition.lines) totals.set(line.kind, addQty(totals.get(line.kind) ?? [], n.unit, line.qty))
  }
  return DISPOSITIONS.filter((d) => totals.has(d.value)).map((d) => ({ kind: d.value, label: d.label, qty: totals.get(d.value) ?? [] }))
}

// ---------- Pareto ----------

export type ParetoDimension = 'defect' | 'product' | 'line' | 'supplier'

export interface ParetoDimensionInfo {
  value: ParetoDimension
  label: string
  /** ข้อความเมื่อไม่มีข้อมูลในเดือน */
  empty: string
  pick: (ncr: Ncr) => string | null
}

const fromLine = (n: Ncr) => n.stage === 'in-process' || n.stage === 'final'

export const PARETO_DIMENSIONS: ParetoDimensionInfo[] = [
  { value: 'defect', label: 'ประเภทของเสีย', empty: 'ไม่มี NCR ในเดือนนี้', pick: (n) => n.defectType },
  { value: 'product', label: 'สินค้า/ชิ้นส่วน', empty: 'ไม่มี NCR ในเดือนนี้', pick: (n) => n.product },
  { value: 'line', label: 'ไลน์/กระบวนการ', empty: 'ไม่มี NCR ที่พบระหว่างผลิตหรือก่อนส่งในเดือนนี้', pick: (n) => (fromLine(n) ? n.origin : null) },
  { value: 'supplier', label: 'ผู้ขาย', empty: 'ไม่มี NCR ที่พบตอนรับเข้าในเดือนนี้', pick: (n) => (n.stage === 'incoming' ? n.origin : null) },
]

/** แสดงกี่อันดับก่อนรวมที่เหลือเป็นแถวเดียว */
export const PARETO_TOP = 6

export interface ParetoRow {
  label: string
  count: number
  share: number
  cumulative: number
  /** อยู่ในกลุ่มที่รวมกันถึง 80% (ควรแก้ก่อน) */
  vital: boolean
  qty: QtyByUnit[]
}

export interface Pareto {
  total: number
  rows: ParetoRow[]
  /** รายการที่เหลือหลังอันดับที่แสดง รวมเป็นแถวเดียว */
  rest: { items: number; count: number; share: number; vital: boolean } | null
  /** จำนวนรายการในกลุ่ม 80% และสัดส่วนรวมของกลุ่มนั้น */
  vitalItems: number
  vitalShare: number
}

const nameOf = (text: string) => text.replace(/\s+/g, ' ').trim()
const keyOf = (name: string) => name.toLocaleLowerCase('th')

/** ชื่อที่ใช้บ่อยที่สุดในกลุ่ม (เท่ากันเลือกตามตัวอักษร) */
function mostUsed(names: Map<string, number>): string {
  return [...names].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'th'))[0][0]
}

/**
 * นับจำนวนใบตามค่าที่ pick คืน (null = ไม่นับในมุมนี้) เรียงมากไปน้อย
 * กลุ่ม 80% = รายการจากบนลงล่างที่สัดส่วนสะสมก่อนหน้ายังไม่ถึง 80%
 * รวมถึงรายการที่จำนวนเท่ากับรายการสุดท้ายของกลุ่ม ไม่ให้ลำดับตัวอักษรเป็นตัวตัดสินว่าอันไหนต้องแก้ก่อน
 */
export function pareto(ncrs: Ncr[], pick: (ncr: Ncr) => string | null, top = PARETO_TOP): Pareto {
  const groups = new Map<string, { names: Map<string, number>; count: number; qty: QtyByUnit[] }>()
  let total = 0
  for (const n of counted(ncrs)) {
    const raw = pick(n)
    const name = raw ? nameOf(raw) : ''
    if (!name) continue
    const key = keyOf(name)
    const group = groups.get(key) ?? { names: new Map<string, number>(), count: 0, qty: [] }
    group.count++
    group.names.set(name, (group.names.get(name) ?? 0) + 1)
    group.qty = addQty(group.qty, n.unit, n.qty)
    groups.set(key, group)
    total++
  }

  const sorted = [...groups.values()]
    .map((g) => ({ label: mostUsed(g.names), count: g.count, qty: g.qty }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'th'))
  let running = 0
  let lastVitalCount = 0
  const all: ParetoRow[] = sorted.map((g) => {
    // เทียบแบบจำนวนเต็ม (running / total < 4/5) เลี่ยงปัดเศษทศนิยมตรงขอบ 80% พอดี
    const vital = running * 5 < total * 4 || g.count === lastVitalCount
    if (vital) lastVitalCount = g.count
    running += g.count
    return { ...g, share: g.count / total, cumulative: running / total, vital }
  })

  // เหลือแค่รายการเดียวก็แสดงชื่อไปเลย ไม่ต้องรวมเป็น "อื่นอีก 1 รายการ"
  const shown = all.length > top + 1 ? all.slice(0, top) : all
  const hidden = all.slice(shown.length)
  const restCount = hidden.reduce((sum, r) => sum + r.count, 0)
  const vitalRows = all.filter((r) => r.vital)
  return {
    total,
    rows: shown,
    rest: hidden.length ? { items: hidden.length, count: restCount, share: restCount / total, vital: hidden.some((r) => r.vital) } : null,
    vitalItems: vitalRows.length,
    vitalShare: vitalRows.length ? vitalRows[vitalRows.length - 1].cumulative : 0,
  }
}

// ---------- แนวโน้ม ----------

export interface TrendPoint {
  /** เดือน (YYYY-MM) หรือวันจันทร์ของสัปดาห์ (YYYY-MM-DD) */
  key: string
  count: number
  /** อยู่ในเดือนที่เลือก */
  selected: boolean
  /** ช่วงที่ยังไม่จบ นับถึงวันนี้ */
  current: boolean
}

function countBy(ncrs: Ncr[], keyOfNcr: (ncr: Ncr) => string): Map<string, number> {
  const counts = new Map<string, number>()
  for (const n of counted(ncrs)) {
    const key = keyOfNcr(n)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
}

/** จำนวน NCR รายเดือน จนถึงเดือนที่เลือก */
export function monthlyTrend(ncrs: Ncr[], month: MonthKey, today: DateKey, months = 12): TrendPoint[] {
  const counts = countBy(ncrs, (n) => monthOf(n.foundOn))
  return Array.from({ length: months }, (_, i) => {
    const key = addMonths(month, i - months + 1)
    return { key, count: counts.get(key) ?? 0, selected: key === month, current: key === monthOf(today) }
  })
}

/** จำนวน NCR รายสัปดาห์ (เริ่มวันจันทร์) จนถึงสัปดาห์ของวันสุดท้ายของเดือนที่เลือก หรือวันนี้ถ้าเป็นเดือนปัจจุบัน */
export function weeklyTrend(ncrs: Ncr[], month: MonthKey, today: DateKey, weeks = 13): TrendPoint[] {
  const { first, last } = monthDays(month)
  const end = weekStart(last < today ? last : today)
  const counts = countBy(ncrs, (n) => weekStart(n.foundOn))
  return Array.from({ length: weeks }, (_, i) => {
    const key = addDays(end, (i - weeks + 1) * 7)
    const sunday = addDays(key, 6)
    return { key, count: counts.get(key) ?? 0, selected: key <= last && sunday >= first, current: key <= today && today <= sunday }
  })
}

// ---------- งานค้าง ณ วันนี้ ----------

export const AGE_BUCKETS: { label: string; min: number; max: number }[] = [
  { label: '0–2 วัน', min: 0, max: DISPOSITION_DUE_DAYS },
  { label: '3–7 วัน', min: DISPOSITION_DUE_DAYS + 1, max: 7 },
  { label: '8–14 วัน', min: 8, max: CLOSE_DUE_DAYS },
  { label: `เกิน ${CLOSE_DUE_DAYS} วัน`, min: CLOSE_DUE_DAYS + 1, max: Infinity },
]

export interface BacklogCell {
  count: number
  overdue: number
}

export interface Backlog {
  rows: { label: string; open: BacklogCell; dispositioned: BacklogCell }[]
  open: number
  dispositioned: number
  /** ใบที่เกินกำหนด (กติกาเดียวกับหน้ารายการ) เก่าสุดก่อน */
  overdue: Ncr[]
}

/** NCR ที่รอตัดสินและรอปิดทุกใบ แยกตามอายุนับจากวันที่พบ */
export function backlog(ncrs: Ncr[], today: DateKey): Backlog {
  const active = ncrs.filter(isActive)
  const cell = (items: Ncr[]): BacklogCell => ({ count: items.length, overdue: items.filter((n) => isOverdue(n, today)).length })
  return {
    rows: AGE_BUCKETS.map((b) => {
      const inBucket = active.filter((n) => {
        const age = ageDays(n, today)
        return age >= b.min && age <= b.max
      })
      return {
        label: b.label,
        open: cell(inBucket.filter((n) => n.status === 'open')),
        dispositioned: cell(inBucket.filter((n) => n.status === 'dispositioned')),
      }
    }),
    open: active.filter((n) => n.status === 'open').length,
    dispositioned: active.filter((n) => n.status === 'dispositioned').length,
    overdue: active.filter((n) => isOverdue(n, today)).sort((a, b) => a.foundOn.localeCompare(b.foundOn) || a.no.localeCompare(b.no)),
  }
}
