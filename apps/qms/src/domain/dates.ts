/** วันที่แบบ YYYY-MM-DD ตามเวลาของเครื่อง */
export type DateKey = string

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/
const pad = (n: number) => String(n).padStart(2, '0')

export function toDateKey(d: Date): DateKey {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** วันที่ (ตามเวลาเครื่อง) ของเวลาแบบ ISO */
export function dateKeyOf(iso: string): DateKey {
  return toDateKey(new Date(iso))
}

export function fromDateKey(key: DateKey): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function isDateKey(value: unknown): value is DateKey {
  if (typeof value !== 'string' || !DATE_KEY.test(value)) return false
  return toDateKey(fromDateKey(value)) === value
}

export function addDays(key: DateKey, days: number): DateKey {
  const d = fromDateKey(key)
  d.setDate(d.getDate() + days)
  return toDateKey(d)
}

/** จำนวนวันปฏิทินจาก `from` ถึง `to` */
export function daysBetween(from: DateKey, to: DateKey): number {
  return Math.round((fromDateKey(to).getTime() - fromDateKey(from).getTime()) / 86_400_000)
}

const dayFmt = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', year: '2-digit' })
const timeFmt = new Intl.DateTimeFormat('th-TH', { hour: '2-digit', minute: '2-digit' })

/** "3 ธ.ค. 69" */
export function formatDate(key: DateKey): string {
  return dayFmt.format(fromDateKey(key))
}

/** "3 ธ.ค. 69 14:05" */
export function formatDateTime(iso: string): string {
  const d = new Date(iso)
  return `${dayFmt.format(d)} ${timeFmt.format(d)}`
}

/** "2026-12-03 14:05" สำหรับ CSV ที่ Excel อ่านเป็นวันเวลาได้ */
export function isoLocalDateTime(iso: string): string {
  const d = new Date(iso)
  return `${toDateKey(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
