import { addDays, dateKeyOf, daysBetween, formatDayMonth, formatLongDay, formatShortDay, formatWeekday, fromDateKey, weekDays, withDay, type DateKey } from './dates'
import { createLoop, emptyDraft, isClosed, progress, scheduleOn, setHorizon, setStatus, type Loop } from './loop'
import { formatClock } from './nudges'

// โหมดง่าย: หน้าเดียวของแต่ละวัน จดแล้วติ๊ก งานที่ทำแล้วจางอยู่ที่เดิมและย้อนดูเป็นรายวันได้

export const LATER = 'later'

/** หน้าของรายการ: วันที่ หรือกอง "ไว้ก่อน" */
export type Page = DateKey

/** งานที่ทำเสร็จยังแสดงในหน้า "ไว้ก่อน" ต่ออีกกี่วัน */
const LATER_DONE_DAYS = 7
/** ค้างกี่วันถึงเริ่มเตือนด้วยสี */
const STALE_DAYS = 3

const closedDay = (loop: Loop): DateKey | null => (loop.status === 'done' && loop.closedAt ? dateKeyOf(loop.closedAt) : null)

/**
 * หน้าที่งานนี้อยู่
 * งานในวันนี้นับจากวันแรกที่ขึ้นรายการ การยกข้ามวันจึงไม่ทำให้ลืมว่าค้างมานานแค่ไหน
 * งานอื่นอยู่ที่วันที่ลงไว้ ไม่มีก็ดูกำหนดส่ง ไม่มีอีกคือยังไม่ลงวัน
 */
export function placeOf(loop: Loop): Page {
  if (loop.horizon === 'today') return loop.listedOn ?? loop.carriedFrom ?? loop.plannedDate ?? dateKeyOf(loop.createdAt)
  return loop.plannedDate ?? loop.dueDate ?? LATER
}

/** งานนี้นับว่าเสร็จแล้วเมื่อมองจากหน้านี้หรือไม่: วันที่ผ่านไปแล้วดูว่าเสร็จวันนั้นพอดีไหม */
export function isDoneOn(loop: Loop, page: Page, today: DateKey): boolean {
  const day = closedDay(loop)
  if (!day) return false
  if (page === LATER || page > today) return true
  return day === page
}

function belongsOn(loop: Loop, page: Page, today: DateKey): boolean {
  const place = placeOf(loop)
  const closed = closedDay(loop)
  if (page === LATER) return place === LATER && (!closed || closed >= addDays(today, -LATER_DONE_DAYS))
  if (page > today) return place === page
  if (page === today) return closed === today || (!closed && place !== LATER && place <= today)
  return (
    closed === page ||
    (place !== LATER && place <= page && dateKeyOf(loop.createdAt) <= page && (!closed || closed > page))
  )
}

/** งานของหน้านี้ เรียงตามลำดับที่จดเสมอ ติ๊กแล้วไม่ขยับที่ */
export function pageRows(loops: Loop[], page: Page, today: DateKey): Loop[] {
  return loops
    .filter((l) => l.status !== 'dropped' && belongsOn(l, page, today))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
}

export interface Tally {
  left: number
  done: number
}

export function tallyOf(rows: Loop[], page: Page, today: DateKey): Tally {
  const done = rows.filter((l) => isDoneOn(l, page, today)).length
  return { done, left: rows.length - done }
}

export type NoteTone = '' | 'warn' | 'danger' | 'info'

export interface RowNote {
  text: string
  tone: NoteTone
}

const clockOf = (iso: string) => {
  const d = new Date(iso)
  return formatClock(d.getHours() * 60 + d.getMinutes())
}

/** ข้อความเล็กท้ายแถว เลือกเรื่องเดียวที่สำคัญที่สุด */
export function rowNote(loop: Loop, page: Page, today: DateKey): RowNote {
  const closed = closedDay(loop)
  if (closed) {
    if (!isDoneOn(loop, page, today) || page !== closed) return { text: `เสร็จ ${formatShortDay(closed)}`, tone: '' }
    // ติ๊กย้อนหลังไม่มีเวลาจริงให้แสดง
    return { text: dateKeyOf(loop.lastProgressAt) === closed ? clockOf(loop.closedAt!) : '', tone: '' }
  }
  if (loop.status === 'waiting' && loop.waitingOn) return { text: `รอ ${loop.waitingOn}`, tone: 'info' }
  if (page === today && loop.dueDate && loop.dueDate <= today) {
    const late = daysBetween(loop.dueDate, today)
    return late === 0 ? { text: 'ครบกำหนดวันนี้', tone: 'warn' } : { text: `เลยกำหนด ${late} วัน`, tone: 'danger' }
  }
  const place = placeOf(loop)
  if (page === today && place !== LATER && place < today) {
    const days = daysBetween(place, today)
    return { text: days === 1 ? 'จากเมื่อวาน' : `ค้าง ${days} วัน`, tone: days >= STALE_DAYS ? 'warn' : '' }
  }
  if (page !== LATER && page < today) return { text: 'ยังค้าง', tone: '' }
  if (loop.dueDate) return { text: withDay('ส่ง', loop.dueDate, today), tone: '' }
  const steps = progress(loop)
  return { text: steps.total > 0 ? `ขั้น ${steps.done}/${steps.total}` : '', tone: '' }
}

/** เที่ยงของวันนั้น ใช้เป็นเวลาปิดงานที่บันทึกย้อนหลัง */
function noonOf(day: DateKey): string {
  const d = fromDateKey(day)
  d.setHours(12)
  return d.toISOString()
}

/** ติ๊กหรือเอาติ๊กออก: ติ๊กในวันที่ผ่านไปแล้วคือบันทึกว่าเสร็จวันนั้น */
export function tick(loop: Loop, page: Page, today: DateKey, now: Date): Loop {
  if (isDoneOn(loop, page, today)) return setStatus(loop, 'active', now)
  const done = setStatus(loop, 'done', now)
  return page !== LATER && page < today ? { ...done, closedAt: noonOf(page) } : done
}

/** จดงานลงหน้านี้: วันที่ผ่านไปแล้วคือบันทึกว่าวันนั้นทำอะไรไป */
export function putOn(title: string, page: Page, today: DateKey, now: Date): Loop {
  const text = title.trim()
  if (page === LATER) return createLoop({ ...emptyDraft('later'), title: text }, now)
  if (page === today) return createLoop({ ...emptyDraft('today'), title: text }, now)
  if (page > today) return scheduleOn(createLoop({ ...emptyDraft('week'), title: text }, now), page, now)
  const done = setStatus(createLoop({ ...emptyDraft('today'), title: text }, now), 'done', now)
  return { ...done, plannedDate: page, listedOn: page, closedAt: noonOf(page) }
}

export function rename(loop: Loop, title: string, now: Date): Loop {
  return { ...loop, title: title.trim(), updatedAt: now.toISOString() }
}

/** ย้ายไปหน้าอื่น: "ไว้ก่อน" คือยังไม่มีวัน จึงล้างกำหนดส่งด้วย ไม่เช่นนั้นงานจะเด้งกลับไปวันนั้น */
export function moveTo(loop: Loop, target: Page, today: DateKey, now: Date): Loop {
  if (target === LATER) return { ...setHorizon(loop, 'later', now), dueDate: null }
  if (target === today) return setHorizon(loop, 'today', now)
  return scheduleOn(loop, target, now)
}

export interface MoveOption {
  label: string
  target: Page
}

/** ทางลัดย้ายวันในเมนูของแถว ตัดหน้าที่งานอยู่แล้วออก */
export function moveOptions(loop: Loop, today: DateKey): MoveOption[] {
  if (isClosed(loop)) return []
  const place = placeOf(loop)
  const tomorrow = addDays(today, 1)
  const options: MoveOption[] = []
  if (place === LATER || place > today) options.push({ label: 'ทำวันนี้', target: today })
  if (place !== tomorrow) options.push({ label: 'พรุ่งนี้', target: tomorrow })
  if (place !== LATER) options.push({ label: 'ไว้ก่อน', target: LATER })
  return options
}

export function pageName(page: Page, today: DateKey): string {
  if (page === LATER) return 'ไว้ก่อน'
  return withDay('', page, today).trim()
}

/** ชื่อหน้าและบรรทัดรอง */
export function pageTitle(page: Page, today: DateKey): [string, string] {
  if (page === LATER) return ['ไว้ก่อน', 'งานที่ยังไม่ลงวัน']
  const diff = daysBetween(today, page)
  if (diff === 0) return ['วันนี้', formatLongDay(page)]
  if (diff === 1) return ['พรุ่งนี้', formatLongDay(page)]
  if (diff === -1) return ['เมื่อวาน', formatLongDay(page)]
  return [formatWeekday(page), formatDayMonth(page)]
}

export interface DaySummary extends Tally {
  date: DateKey
}

export function weekSummary(loops: Loop[], weekStart: DateKey, today: DateKey): DaySummary[] {
  return weekDays(weekStart).map((date) => ({ date, ...tallyOf(pageRows(loops, date, today), date, today) }))
}

export function laterCount(loops: Loop[]): number {
  return loops.filter((l) => !isClosed(l) && placeOf(l) === LATER).length
}
