import {
  CAPA_STATUS_LABEL,
  capaOfNcr,
  capaProblems,
  closedOn,
  fixedOn,
  isLate,
  rootCauseOf,
  verifyFrom,
  whysText,
  type Capa,
  type CapaAction,
} from './capa'
import { dateKeyOf, isoLocalDateTime, toDateKey, type DateKey } from './dates'
import { DISPOSITIONS, STATUS_LABEL, ageDays, closedInDays, isOverdue, linesText, stageLabel, type Ncr } from './ncr'

// ส่งออกเป็น CSV ให้ Excel เปิดได้ทันที: UTF-8 มี BOM (ภาษาไทยไม่เพี้ยน), ขึ้นบรรทัดแบบ CRLF,
// วันที่เป็น YYYY-MM-DD และจำนวนของแต่ละแบบการตัดสินแยกคอลัมน์ไว้ทำ pivot

type Cell = string | number | null

interface Column<T> {
  header: string
  value: (row: T, today: DateKey) => Cell
}

const NCR_COLUMNS: Column<Ncr>[] = [
  { header: 'เลขที่ NCR', value: (n) => n.no },
  { header: 'สถานะ', value: (n) => STATUS_LABEL[n.status] },
  { header: 'วันที่พบ', value: (n) => n.foundOn },
  { header: 'พบที่', value: (n) => stageLabel(n.stage) },
  { header: 'ไลน์/ผู้ขาย/ลูกค้า', value: (n) => n.origin },
  { header: 'สินค้า/ชิ้นส่วน', value: (n) => n.product },
  { header: 'ล็อต', value: (n) => n.lot },
  { header: 'ประเภทของเสีย', value: (n) => n.defectType },
  { header: 'จำนวน', value: (n) => n.qty },
  { header: 'หน่วย', value: (n) => n.unit },
  { header: 'รายละเอียด', value: (n) => n.description },
  { header: 'การกักกันเบื้องต้น', value: (n) => n.containment },
  { header: 'ผู้พบ', value: (n) => n.reportedBy },
  { header: 'การตัดสิน', value: (n) => (n.disposition ? linesText(n.disposition.lines, n.unit) : '') },
  ...DISPOSITIONS.map((d) => ({
    header: d.label,
    value: (n: Ncr) => n.disposition?.lines.find((l) => l.kind === d.value)?.qty ?? null,
  })),
  { header: 'ผู้ตัดสิน', value: (n) => n.disposition?.by ?? '' },
  { header: 'ผู้อนุมัติ (ใช้ตามสภาพ)', value: (n) => n.disposition?.approvedBy ?? '' },
  { header: 'หมายเหตุการตัดสิน', value: (n) => n.disposition?.note ?? '' },
  { header: 'วันที่ตัดสิน', value: (n) => (n.disposition ? dateKeyOf(n.disposition.at) : '') },
  { header: 'วันที่ปิด', value: (n) => (n.closure ? dateKeyOf(n.closure.at) : '') },
  { header: 'ผู้ปิด', value: (n) => n.closure?.by ?? '' },
  { header: 'ผลตรวจยืนยัน', value: (n) => n.closure?.note ?? '' },
  { header: 'จำนวนวัน (ถึงวันปิดหรือวันนี้)', value: (n, today) => (n.status === 'cancelled' ? null : (closedInDays(n) ?? ageDays(n, today))) },
  { header: 'เกินกำหนด', value: (n, today) => (isOverdue(n, today) ? 'ใช่' : '') },
  { header: 'เหตุผลยกเลิก', value: (n) => n.cancellation?.reason ?? '' },
  { header: 'จำนวนรูป', value: (n) => n.photoIds.length },
  { header: 'บันทึกเมื่อ', value: (n) => isoLocalDateTime(n.createdAt) },
]

/** ข้อความที่ขึ้นต้นด้วย = + - @ จะถูก Excel ตีความเป็นสูตร จึงใส่ ' นำหน้า */
function cell(value: Cell): string {
  if (value === null) return ''
  if (typeof value === 'number') return String(value)
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

function toCsv<T>(columns: Column<T>[], rows: T[], today: DateKey): string {
  const lines = [columns.map((c) => cell(c.header)), ...rows.map((r) => columns.map((c) => cell(c.value(r, today))))].map((r) => r.join(','))
  return `\uFEFF${lines.join('\r\n')}\r\n`
}

const byCreated = (a: { createdAt: string }, b: { createdAt: string }) => a.createdAt.localeCompare(b.createdAt)

/** CSV ของ NCR ทุกใบ เรียงตามเวลาที่บันทึก — คอลัมน์ CAPA อยู่ท้ายสุด ตารางใน Excel ที่อ้างคอลัมน์เดิมจึงไม่เลื่อน */
export function ncrCsv(ncrs: Ncr[], capas: Capa[], today: DateKey): string {
  const columns: Column<Ncr>[] = [...NCR_COLUMNS, { header: 'CAPA', value: (n) => capaOfNcr(capas, n.id)?.no ?? '' }]
  return toCsv(columns, [...ncrs].sort(byCreated), today)
}

export const csvFileName = (now: Date) => `qms-ncr-${toDateKey(now)}.csv`

/** "ทำชั้นวางเพิ่ม — สมชาย, ภายใน 2026-12-08, เสร็จ 2026-12-06" */
function actionLine(a: CapaAction): string {
  return `${a.text} — ${a.owner}, ภายใน ${a.due}${a.doneOn ? `, เสร็จ ${a.doneOn}` : ''}${a.cancelled ? ', ยกเลิก' : ''}`
}

/** ทะเบียน CAPA หนึ่งแถวต่อ CAPA เรียงตามเวลาที่เปิด — งานแก้ไขอยู่ในเซลล์เดียว งานละบรรทัด */
export function capaCsv(capas: Capa[], ncrs: Ncr[], today: DateKey): string {
  const noOf = new Map(ncrs.map((n) => [n.id, n.no]))
  const live = (c: Capa) => c.actions.filter((a) => !a.cancelled)
  const lastCheck = (c: Capa) => c.checks.at(-1)
  const columns: Column<Capa>[] = [
    { header: 'เลขที่ CAPA', value: (c) => c.no },
    { header: 'สถานะ', value: (c) => CAPA_STATUS_LABEL[c.status] },
    { header: 'ปัญหา', value: (c) => capaProblems(c, ncrs).map((p) => p.text).join(' | ') },
    { header: 'NCR', value: (c) => c.ncrIds.map((id) => noOf.get(id) ?? '').filter(Boolean).join(', ') },
    { header: 'ผู้รับผิดชอบ', value: (c) => c.owner },
    { header: 'วันที่เปิด', value: (c) => dateKeyOf(c.createdAt) },
    { header: 'สาเหตุที่แท้จริง', value: (c) => rootCauseOf(c) ?? '' },
    { header: '5 Why', value: (c) => (c.rootCause ? whysText(c.rootCause.whys) : '') },
    { header: 'ผู้วิเคราะห์', value: (c) => c.rootCause?.by ?? '' },
    { header: 'งานแก้ไข', value: (c) => c.actions.map(actionLine).join('\n') },
    { header: 'จำนวนงาน', value: (c) => live(c).length },
    { header: 'งานที่เสร็จ', value: (c) => live(c).filter((a) => a.doneOn).length },
    { header: 'งานเลยกำหนด', value: (c, day) => c.actions.filter((a) => isLate(a, day)).length },
    { header: 'วันแก้เสร็จ', value: (c) => fixedOn(c) ?? '' },
    { header: 'ตรวจผลได้ตั้งแต่', value: (c) => verifyFrom(c) ?? '' },
    { header: 'ผลตรวจล่าสุด', value: (c) => (lastCheck(c) ? (lastCheck(c)?.effective ? 'ได้ผล' : 'ไม่ได้ผล') : '') },
    { header: 'ผู้ตรวจผล', value: (c) => lastCheck(c)?.by ?? '' },
    { header: 'สิ่งที่แอปนับตอนตรวจ', value: (c) => lastCheck(c)?.finding ?? '' },
    { header: 'หมายเหตุผลตรวจ', value: (c) => lastCheck(c)?.note ?? '' },
    { header: 'วันที่ปิด', value: (c) => closedOn(c) ?? '' },
    { header: 'เหตุผลยกเลิก', value: (c) => c.cancellation?.reason ?? '' },
  ]
  return toCsv(columns, [...capas].sort(byCreated), today)
}

export const capaCsvFileName = (now: Date) => `qms-capa-${toDateKey(now)}.csv`
