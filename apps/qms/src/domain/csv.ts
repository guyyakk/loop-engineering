import { dateKeyOf, isoLocalDateTime, toDateKey, type DateKey } from './dates'
import { DISPOSITIONS, STATUS_LABEL, ageDays, closedInDays, isOverdue, linesText, stageLabel, type Ncr } from './ncr'

// ส่งออก NCR เป็น CSV ให้ Excel เปิดได้ทันที: UTF-8 มี BOM (ภาษาไทยไม่เพี้ยน), ขึ้นบรรทัดแบบ CRLF,
// วันที่เป็น YYYY-MM-DD และจำนวนของแต่ละแบบการตัดสินแยกคอลัมน์ไว้ทำ pivot

type Cell = string | number | null

const COLUMNS: { header: string; value: (ncr: Ncr, today: DateKey) => Cell }[] = [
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

/** CSV ของ NCR ทุกใบ เรียงตามเวลาที่บันทึก */
export function ncrCsv(ncrs: Ncr[], today: DateKey): string {
  const rows = [...ncrs]
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((n) => COLUMNS.map((c) => cell(c.value(n, today))))
  const lines = [COLUMNS.map((c) => cell(c.header)), ...rows].map((r) => r.join(','))
  return `\uFEFF${lines.join('\r\n')}\r\n`
}

export const csvFileName = (now: Date) => `qms-ncr-${toDateKey(now)}.csv`
